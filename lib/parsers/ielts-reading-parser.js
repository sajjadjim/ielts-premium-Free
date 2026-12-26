/**
 * Deterministic Plain-Text IELTS Reading Parser & Validator
 * -----------------------------------------------------------------------------
 * STRICT RULES:
 * - Zero invented passages, questions, options, answers, or explanations.
 * - Preserves original text, punctuation, apostrophes, and curly quotes verbatim.
 * - Handles separator lines, paragraph labels (A..Z), numbered questions,
 *   inline cloze blanks like `(6) __________`, two-column word lists (`A - weight   F - netting`),
 *   Roman numeral heading lists, and multi-answer MCQ groups (`Choose TWO letters, A - E`).
 */

export const IMPORT_QUESTION_TYPES = [
  { id: 'true_false_not_given', label: 'TRUE / FALSE / NOT GIVEN' },
  { id: 'yes_no_not_given', label: 'YES / NO / NOT GIVEN' },
  { id: 'multiple_choice_single', label: 'Multiple Choice - Single Answer' },
  { id: 'multiple_choice_multiple', label: 'Multiple Choice - Multiple Answers' },
  { id: 'matching_headings', label: 'Matching Headings' },
  { id: 'matching_information', label: 'Matching Information' },
  { id: 'matching_features', label: 'Matching Features' },
  { id: 'matching_sentence_endings', label: 'Matching Sentence Endings' },
  { id: 'sentence_completion', label: 'Sentence Completion' },
  { id: 'summary_completion', label: 'Summary Completion' },
  { id: 'note_completion', label: 'Note Completion' },
  { id: 'table_completion', label: 'Table Completion' },
  { id: 'flowchart_completion', label: 'Flow-chart Completion' },
  { id: 'diagram_label_completion', label: 'Diagram Labelling' },
  { id: 'short_answer', label: 'Short Answer Questions' },
];

const QUESTION_GROUP_RE = /^Questions?\s+(\d+)\s*(?:[-–—]|to)\s*(\d+)\s*$/i;
const PASSAGE_HEADER_RE = /^(?:READING\s+)?PASSAGE\s+(\d+)\s*[:\-–—.]\s*(.+?)\s*$/i;
const SEPARATOR_RE = /^[=\-_─━*]{5,}\s*$/;
const PARAGRAPH_LABEL_RE = /^([A-Z])\.?\s*$/;
const NUMBERED_QUESTION_RE = /^(\d{1,2})[.)]\s+(.*)$/;
const INLINE_BLANK_NUM_RE = /\((\d{1,2})\)\s*_{2,}/g;
const ROMAN_OPTION_RE = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)\s*[-–—:.)]\s+(.+?)\s*$/i;
const LETTER_OPTION_START_RE = /^([A-Z])\s*[-–—:.)]\s+(.+)$/;
const TFNG_TRAILING_RE = /\s*\(\s*TRUE\s*\/\s*FALSE\s*\/\s*NOT\s+GIVEN\s*\)\s*$/i;
const YNNG_TRAILING_RE = /\s*\(\s*YES\s*\/\s*NO\s*\/\s*NOT\s+GIVEN\s*\)\s*$/i;
const WORD_WORD_TO_NUM = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

function isBlank(line) {
  return !line || !line.trim();
}

function isSeparator(line) {
  return SEPARATOR_RE.test(line.trim());
}

/**
 * Splits a single line containing one or two column letter options, e.g.:
 *   "A - weight      F - netting"  -> [{key:"A", text:"weight"}, {key:"F", text:"netting"}]
 *   "A - Rule one"                 -> [{key:"A", text:"Rule one"}]
 */
function parseLetterOptionLine(line) {
  const trimmed = line.trim();
  if (!LETTER_OPTION_START_RE.test(trimmed)) return null;

  // Split multi-column entries separated by 2+ spaces before another `X - ` marker
  const chunks = trimmed.split(/\s{2,}(?=[A-Z]\s*[-–—:.)]\s+)/);
  const parsed = [];
  for (const chunk of chunks) {
    const m = chunk.trim().match(/^([A-Z])\s*[-–—:.)]\s+(.+?)\s*$/);
    if (!m) return null;
    parsed.push({ key: m[1].toUpperCase(), text: m[2].trim() });
  }
  return parsed.length > 0 ? parsed : null;
}

function parseRomanOptionLine(line) {
  const m = line.trim().match(ROMAN_OPTION_RE);
  if (!m) return null;
  return { key: m[1].toLowerCase(), text: m[2].trim() };
}

function extractAnswerLimit(instructionsText) {
  const match = instructionsText.match(
    /(ONE\s+WORD\s+AND\/OR\s+A\s+NUMBER|ONE\s+WORD\s+ONLY|NO\s+MORE\s+THAN\s+(?:ONE|TWO|THREE|FOUR)\s+WORDS?(?:\s+AND\/OR\s+A\s+NUMBER)?)/i
  );
  return match ? match[1].replace(/\s+/g, ' ').trim().toUpperCase() : null;
}

function extractRequiredAnswers(instructionsText, questionType) {
  if (questionType === 'multiple_choice_multiple') {
    const m = instructionsText.match(/Choose\s+(TWO|THREE|FOUR|FIVE|[2-5])\s+(?:letters|answers|options)/i);
    if (m) {
      const token = m[1].toLowerCase();
      return WORD_WORD_TO_NUM[token] || Number(token) || 2;
    }
    return 2;
  }
  return 1;
}

function extractLetterRangeOptions(instructionsText) {
  // e.g. "paragraphs (A - G)" or "letters A - J" or "A - E"
  const m = instructionsText.match(/(?:paragraphs?|sections?|statements?|letters?)\s*\(?\s*([A-Z])\s*[-–—]\s*([A-Z])\s*\)?/i);
  if (!m) return null;
  const startCode = m[1].toUpperCase().charCodeAt(0);
  const endCode = m[2].toUpperCase().charCodeAt(0);
  if (endCode < startCode || endCode - startCode > 14) return null;
  const opts = [];
  for (let c = startCode; c <= endCode; c++) {
    const letter = String.fromCharCode(c);
    opts.push({ key: letter, text: `Paragraph ${letter}` });
  }
  return opts;
}

function detectQuestionType(instructionsText, hasRomanList, hasWordList, hasInlineOptions) {
  const text = instructionsText.toLowerCase();

  if (/\btrue\b[\s\S]*\bfalse\b[\s\S]*\bnot\s+given\b/i.test(text)) return 'true_false_not_given';
  if (/\byes\b[\s\S]*\bno\b[\s\S]*\bnot\s+given\b/i.test(text)) return 'yes_no_not_given';
  if (/choose\s+(?:two|three|four|five|[2-5])\s+(?:letters|answers|options)/i.test(text)) {
    return 'multiple_choice_multiple';
  }
  if (/correct\s+heading|list\s+of\s+headings/i.test(text) || hasRomanList) return 'matching_headings';
  if (/which\s+(?:paragraph|section)\s+(?:mentions|contains|has|gives)/i.test(text)) {
    return 'matching_information';
  }
  if (/sentence\s+endings?/i.test(text)) return 'matching_sentence_endings';
  if (/choose\s+the\s+correct\s+(?:person|researcher|writer|author|name|feature|option\s+for\s+each)|match\s+(?:each|the\s+following)/i.test(text)) {
    return 'matching_features';
  }
  if (/complete\s+the\s+notes?/i.test(text)) return 'note_completion';
  if (/complete\s+the\s+summary/i.test(text) || hasWordList) return 'summary_completion';
  if (/complete\s+the\s+table/i.test(text)) return 'table_completion';
  if (/flow[\s-]?chart/i.test(text)) return 'flowchart_completion';
  if (/diagram|label\s+the/i.test(text)) return 'diagram_label_completion';
  if (/complete\s+the\s+sentences?/i.test(text)) return 'sentence_completion';
  if (/short\s+answer|answer\s+the\s+questions?\s+below/i.test(text)) return 'short_answer';
  if (/choose\s+the\s+correct\s+(?:answer|letter)/i.test(text) || hasInlineOptions) {
    return 'multiple_choice_single';
  }

  return 'short_answer';
}

/**
 * Splits a passage body into structured paragraphs while preserving original text verbatim.
 */
function parsePassageParagraphs(bodyLines) {
  const trimmedLines = [...bodyLines];
  while (trimmedLines.length > 0 && isBlank(trimmedLines[0])) trimmedLines.shift();
  while (trimmedLines.length > 0 && isBlank(trimmedLines[trimmedLines.length - 1])) trimmedLines.pop();

  if (trimmedLines.length === 0) {
    return { content: '', paragraphs: [] };
  }

  const content = trimmedLines.join('\n').replace(/\n{3,}/g, '\n\n');

  // Detect if passage uses standalone single-letter labels (A, B, C...)
  const labelIndexes = [];
  for (let i = 0; i < trimmedLines.length; i++) {
    const m = trimmedLines[i].trim().match(PARAGRAPH_LABEL_RE);
    if (m) {
      // Must be followed by a non-blank text line (not another label)
      const next = trimmedLines[i + 1];
      if (next && !isBlank(next) && !PARAGRAPH_LABEL_RE.test(next.trim())) {
        labelIndexes.push({ index: i, label: m[1] });
      }
    }
  }

  if (labelIndexes.length >= 2) {
    const paragraphs = [];
    for (let k = 0; k < labelIndexes.length; k++) {
      const start = labelIndexes[k].index + 1;
      const end = k + 1 < labelIndexes.length ? labelIndexes[k + 1].index : trimmedLines.length;
      const paraText = trimmedLines
        .slice(start, end)
        .join('\n')
        .trim();
      paragraphs.push({
        paragraphLabel: labelIndexes[k].label,
        paragraphOrder: k + 1,
        content: paraText,
      });
    }
    return { content, paragraphs };
  }

  // Unlabeled paragraphs separated by blank lines
  const rawParagraphs = content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    content,
    paragraphs: rawParagraphs.map((p, idx) => ({
      paragraphLabel: null,
      paragraphOrder: idx + 1,
      content: p,
    })),
  };
}

/**
 * Parses a single question group block between `Questions X - Y` and the next group/passage.
 */
function parseQuestionGroup(groupStart, groupEnd, rawLines, groupOrder, passageNumber) {
  const lines = [...rawLines];
  while (lines.length > 0 && isBlank(lines[0])) lines.shift();
  while (lines.length > 0 && isBlank(lines[lines.length - 1])) lines.pop();

  const instructionLines = [];
  const sharedOptions = [];
  const items = [];
  let hasRomanList = false;
  let hasWordList = false;
  let hasInlineOptions = false;
  let inListHeader = null; // 'headings' | 'wordlist' | null
  let readingQuestionsStarted = false;
  let currentQuestion = null;
  let clozeContextLines = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (isBlank(trimmed)) {
      if (!readingQuestionsStarted && inListHeader && sharedOptions.length > 0) {
        inListHeader = null;
      }
      continue;
    }

    if (isSeparator(trimmed)) continue;

    // Detect list headings labels
    if (/^list\s+of\s+headings\s*:?$/i.test(trimmed)) {
      inListHeader = 'headings';
      continue;
    }
    if (/^word\s+list\s*:?$/i.test(trimmed)) {
      inListHeader = 'wordlist';
      hasWordList = true;
      continue;
    }

    // Check numbered question start (e.g., "1. text" or "14. Paragraph B: ____")
    const numMatch = trimmed.match(NUMBERED_QUESTION_RE);
    if (numMatch) {
      const qNum = Number(numMatch[1]);
      if (qNum >= groupStart && qNum <= groupEnd) {
        readingQuestionsStarted = true;
        inListHeader = null;
        if (currentQuestion) items.push(currentQuestion);

        let qText = numMatch[2].trim();
        let inlineOpts = null;
        if (TFNG_TRAILING_RE.test(qText)) {
          qText = qText.replace(TFNG_TRAILING_RE, '').trim();
          inlineOpts = ['TRUE', 'FALSE', 'NOT GIVEN'];
        } else if (YNNG_TRAILING_RE.test(qText)) {
          qText = qText.replace(YNNG_TRAILING_RE, '').trim();
          inlineOpts = ['YES', 'NO', 'NOT GIVEN'];
        }

        currentQuestion = {
          questionNumber: qNum,
          questionText: qText,
          options: inlineOpts,
        };
        continue;
      }
    }

    // Check Roman numeral options (Matching Headings)
    const romanOpt = parseRomanOptionLine(trimmed);
    if (romanOpt && !currentQuestion) {
      hasRomanList = true;
      sharedOptions.push(romanOpt);
      continue;
    }

    // Check Letter options (`A - ...` or two-column `A - weight    F - netting`)
    const letterOpts = parseLetterOptionLine(trimmed);
    if (letterOpts) {
      if (currentQuestion) {
        // Inline options belonging directly to the current MCQ question
        hasInlineOptions = true;
        currentQuestion.options = [
          ...(Array.isArray(currentQuestion.options) ? currentQuestion.options : []),
          ...letterOpts,
        ];
      } else {
        // Shared option bank for the group (word list, matching features, choose TWO A-E)
        sharedOptions.push(...letterOpts);
      }
      continue;
    }

    // Skip standalone helper lines like "(TRUE / FALSE / NOT GIVEN)"
    if (TFNG_TRAILING_RE.test(trimmed) || YNNG_TRAILING_RE.test(trimmed)) {
      if (currentQuestion && !currentQuestion.options) {
        currentQuestion.options = YNNG_TRAILING_RE.test(trimmed)
          ? ['YES', 'NO', 'NOT GIVEN']
          : ['TRUE', 'FALSE', 'NOT GIVEN'];
      }
      continue;
    }

    // Check inline cloze blanks like `(6) __________` or `(32) __________`
    const hasInlineBlank = /\(\d{1,2}\)\s*_{2,}/.test(trimmed);
    if (hasInlineBlank) {
      readingQuestionsStarted = true;
      clozeContextLines.push(trimmed);
      continue;
    }

    // Accumulate continuation or instructions
    if (currentQuestion) {
      currentQuestion.questionText = `${currentQuestion.questionText} ${trimmed}`.trim();
    } else if (!readingQuestionsStarted) {
      instructionLines.push(trimmed);
    } else {
      // Text between cloze blanks (e.g. closing sentence of a summary)
      clozeContextLines.push(trimmed);
    }
  }

  if (currentQuestion) items.push(currentQuestion);

  // Extract individual cloze questions from note/summary lines when no numbered list matched
  const fullClozeText = clozeContextLines.join('\n');
  if (items.length === 0 && clozeContextLines.length > 0) {
    // Line-by-line extraction for bullet notes (`- ... (6) ____ ...`)
    const extractedFromNotes = [];
    for (const line of clozeContextLines) {
      const cleanedLine = line.replace(/^[-•*]\s*/, '').trim();
      const matches = [...cleanedLine.matchAll(INLINE_BLANK_NUM_RE)];
      for (const m of matches) {
        const qNum = Number(m[1]);
        if (qNum >= groupStart && qNum <= groupEnd) {
          extractedFromNotes.push({
            questionNumber: qNum,
            questionText: cleanedLine,
            options: null,
          });
        }
      }
    }
    items.push(...extractedFromNotes);
  }

  const instructionsText = instructionLines.join(' ').replace(/\s+/g, ' ').trim();
  const questionType = detectQuestionType(
    instructionsText,
    hasRomanList,
    hasWordList,
    hasInlineOptions
  );
  const answerLimit = extractAnswerLimit(instructionsText);
  const requiredAnswers = extractRequiredAnswers(instructionsText, questionType);

  let finalSharedOptions = sharedOptions.length > 0 ? sharedOptions : null;
  // Sort two-column word lists alphabetically by key (A, B, C, ..., J) when keys are single letters
  if (
    finalSharedOptions &&
    finalSharedOptions.every((o) => /^[A-Z]$/.test(o.key))
  ) {
    finalSharedOptions = [...finalSharedOptions].sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }

  // For matching_information without an explicit printed list, synthesize paragraph range choices (e.g. A - G)
  if (!finalSharedOptions && questionType === 'matching_information') {
    finalSharedOptions = extractLetterRangeOptions(instructionsText);
  }

  // Standard TFNG / YNNG shared options
  if (!finalSharedOptions && questionType === 'true_false_not_given') {
    finalSharedOptions = [
      { key: 'TRUE', text: 'TRUE' },
      { key: 'FALSE', text: 'FALSE' },
      { key: 'NOT GIVEN', text: 'NOT GIVEN' },
    ];
  } else if (!finalSharedOptions && questionType === 'yes_no_not_given') {
    finalSharedOptions = [
      { key: 'YES', text: 'YES' },
      { key: 'NO', text: 'NO' },
      { key: 'NOT GIVEN', text: 'NOT GIVEN' },
    ];
  }

  // For multi-answer MCQ groups like "Questions 12 - 13: Choose TWO letters, A - E"
  // Create one structured slot per question number in the range sharing the group's option list.
  if (questionType === 'multiple_choice_multiple' && items.length === 0) {
    const promptText =
      instructionLines.find((l) => l.includes('?')) ||
      instructionLines[instructionLines.length - 1] ||
      'Select an answer from the options below.';
    const totalSlots = groupEnd - groupStart + 1;
    for (let n = groupStart; n <= groupEnd; n++) {
      const slotIdx = n - groupStart + 1;
      items.push({
        questionNumber: n,
        questionText:
          totalSlots > 1
            ? `${promptText} (Answer ${slotIdx} of ${totalSlots})`
            : promptText,
        options: null, // Uses group.sharedOptions
      });
    }
  }

  // Preserve summary/note passage context in instructions if present
  const finalInstructions =
    clozeContextLines.length > 0 && questionType === 'summary_completion'
      ? `${instructionsText}\n\n${fullClozeText}`.trim()
      : instructionsText;

  return {
    groupOrder,
    passageNumber,
    groupStart,
    groupEnd,
    questionType,
    instructions: finalInstructions,
    answerLimit,
    requiredAnswers,
    sharedOptions: finalSharedOptions,
    items: items.sort((a, b) => a.questionNumber - b.questionNumber),
  };
}

/**
 * Main Entry Point: Parses plain-text IELTS Reading test into structured JSON.
 */
export function parseIeltsReadingText(rawText, customTitle = '') {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  let detectedTitle = '';
  const passageMarkers = [];
  const unexpectedBeforeFirstPassage = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const match = trimmed.match(PASSAGE_HEADER_RE);
    if (match) {
      passageMarkers.push({
        lineIndex: i,
        passageNumber: Number(match[1]),
        title: match[2].trim(),
      });
    } else if (passageMarkers.length === 0 && !isBlank(trimmed) && !isSeparator(trimmed)) {
      if (!detectedTitle) {
        detectedTitle = trimmed;
      } else {
        unexpectedBeforeFirstPassage.push(trimmed);
      }
    }
  }

  const passages = [];
  let globalGroupOrder = 0;

  for (let pIdx = 0; pIdx < passageMarkers.length; pIdx++) {
    const marker = passageMarkers[pIdx];
    const sectionStart = marker.lineIndex + 1;
    const sectionEnd =
      pIdx + 1 < passageMarkers.length ? passageMarkers[pIdx + 1].lineIndex : lines.length;
    const sectionLines = lines.slice(sectionStart, sectionEnd);

    // Trim trailing separator lines and non-passage footers at the very end of the final passage
    while (
      sectionLines.length > 0 &&
      (isBlank(sectionLines[sectionLines.length - 1]) ||
        isSeparator(sectionLines[sectionLines.length - 1]))
    ) {
      sectionLines.pop();
    }

    // Locate Question Group headers within this passage section
    const groupMarkers = [];
    for (let i = 0; i < sectionLines.length; i++) {
      const m = sectionLines[i].trim().match(QUESTION_GROUP_RE);
      if (m) {
        groupMarkers.push({
          lineIndex: i,
          start: Number(m[1]),
          end: Number(m[2]),
        });
      }
    }

    const passageBodyLines =
      groupMarkers.length > 0
        ? sectionLines.slice(0, groupMarkers[0].lineIndex)
        : sectionLines;

    const { content, paragraphs } = parsePassageParagraphs(passageBodyLines);
    const questionGroups = [];

    for (let gIdx = 0; gIdx < groupMarkers.length; gIdx++) {
      globalGroupOrder += 1;
      const gStart = groupMarkers[gIdx].lineIndex + 1;
      const gEnd =
        gIdx + 1 < groupMarkers.length ? groupMarkers[gIdx + 1].lineIndex : sectionLines.length;
      const gLines = sectionLines.slice(gStart, gEnd);
      questionGroups.push(
        parseQuestionGroup(
          groupMarkers[gIdx].start,
          groupMarkers[gIdx].end,
          gLines,
          globalGroupOrder,
          marker.passageNumber
        )
      );
    }

    passages.push({
      passageNumber: marker.passageNumber,
      title: marker.title,
      content,
      paragraphs,
      questionGroups,
    });
  }

  const parsed = {
    testTitle:
      (customTitle && customTitle.trim()) ||
      detectedTitle ||
      'IELTS Reading Practice Test',
    passages,
    meta: {
      unexpectedBeforeFirstPassage,
    },
  };

  const validationReport = validateParsedReadingTest(parsed);
  return { parsed, validationReport };
}

/**
 * Validates the parsed IELTS Reading test structure before saving/publishing.
 * Flags missing/duplicate question numbers, empty content, missing options,
 * inconsistent ranges, and incomplete multiple-answer groups.
 */
export function validateParsedReadingTest(parsed) {
  const errors = [];
  const warnings = [];
  const passageStatuses = [];
  const typeCounts = {};

  const passages = Array.isArray(parsed?.passages) ? parsed.passages : [];
  if (passages.length === 0) {
    errors.push(
      'No passages detected. Start each passage with a heading like "PASSAGE 1: TITLE".'
    );
  }

  let totalParagraphs = 0;
  let totalGroups = 0;
  const allQuestionNumbers = [];

  for (const passage of passages) {
    const pErrors = [];
    const pWarnings = [];

    if (!passage.title || !passage.title.trim()) {
      pErrors.push(`Passage ${passage.passageNumber} is missing a title.`);
    }
    if (!passage.content || !passage.content.trim()) {
      pErrors.push(`Passage ${passage.passageNumber} has empty content.`);
    }

    totalParagraphs += (passage.paragraphs || []).length;
    const groups = passage.questionGroups || [];
    totalGroups += groups.length;

    if (groups.length === 0) {
      pWarnings.push(`Passage ${passage.passageNumber} has no question groups attached.`);
    }

    for (const group of groups) {
      typeCounts[group.questionType] = (typeCounts[group.questionType] || 0) + 1;

      if (group.groupEnd < group.groupStart) {
        pErrors.push(
          `Invalid question range (${group.groupStart} - ${group.groupEnd}) in Passage ${passage.passageNumber}.`
        );
      }

      const expectedCount = group.groupEnd - group.groupStart + 1;
      const items = group.items || [];
      if (items.length !== expectedCount) {
        pWarnings.push(
          `Questions ${group.groupStart}–${group.groupEnd}: expected ${expectedCount} questions, detected ${items.length}.`
        );
      }

      if (
        ['multiple_choice_single', 'multiple_choice_multiple', 'matching_headings', 'matching_features'].includes(
          group.questionType
        )
      ) {
        const hasShared = Array.isArray(group.sharedOptions) && group.sharedOptions.length > 0;
        if (group.questionType === 'multiple_choice_multiple') {
          if (!hasShared || group.sharedOptions.length < (group.requiredAnswers || 2)) {
            pWarnings.push(
              `Questions ${group.groupStart}–${group.groupEnd} require ${group.requiredAnswers || 2} answers, but fewer answer options were detected.`
            );
          }
        } else if (group.questionType === 'multiple_choice_single') {
          for (const item of items) {
            if ((!item.options || item.options.length < 2) && !hasShared) {
              pWarnings.push(
                `Question ${item.questionNumber}: missing multiple-choice answer options.`
              );
            }
          }
        } else if (!hasShared) {
          pWarnings.push(
            `Questions ${group.groupStart}–${group.groupEnd} (${group.questionType}): no shared headings/option list detected.`
          );
        }
      }

      for (const item of items) {
        if (!item.questionText || !item.questionText.trim()) {
          pErrors.push(`Question ${item.questionNumber} has empty question text.`);
        }
        allQuestionNumbers.push(item.questionNumber);
      }
    }

    errors.push(...pErrors);
    warnings.push(...pWarnings);

    passageStatuses.push({
      passageNumber: passage.passageNumber,
      title: passage.title,
      paragraphs: (passage.paragraphs || []).length,
      groups: groups.length,
      questions: groups.reduce((s, g) => s + (g.items?.length || 0), 0),
      status: pErrors.length > 0 ? 'error' : pWarnings.length > 0 ? 'warning' : 'valid',
      errors: pErrors,
      warnings: pWarnings,
    });
  }

  // Check duplicates and missing numbers across the entire test
  const seen = new Map();
  const duplicates = [];
  for (const num of allQuestionNumbers) {
    seen.set(num, (seen.get(num) || 0) + 1);
    if (seen.get(num) === 2) duplicates.push(num);
  }
  if (duplicates.length > 0) {
    errors.push(`Duplicate question number(s) detected: ${duplicates.sort((a, b) => a - b).join(', ')}.`);
  }

  const missingNumbers = [];
  if (allQuestionNumbers.length > 0) {
    const maxNum = Math.max(...allQuestionNumbers);
    for (let n = 1; n <= maxNum; n++) {
      if (!seen.has(n)) missingNumbers.push(n);
    }
    if (missingNumbers.length > 0) {
      warnings.push(`Missing question number(s) between 1 and ${maxNum}: ${missingNumbers.join(', ')}.`);
    }
  }

  if (parsed?.meta?.unexpectedBeforeFirstPassage?.length > 0) {
    warnings.push(
      `Detected ${parsed.meta.unexpectedBeforeFirstPassage.length} line(s) before Passage 1 that were not matched as title.`
    );
  }

  const multipleChoiceGroups =
    (typeCounts.multiple_choice_single || 0) + (typeCounts.multiple_choice_multiple || 0);
  const matchingHeadingGroups = typeCounts.matching_headings || 0;
  const completionGroups =
    (typeCounts.note_completion || 0) +
    (typeCounts.sentence_completion || 0) +
    (typeCounts.summary_completion || 0) +
    (typeCounts.table_completion || 0) +
    (typeCounts.flowchart_completion || 0);
  const tfngGroups =
    (typeCounts.true_false_not_given || 0) + (typeCounts.yes_no_not_given || 0);

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    missingNumbers,
    duplicates,
    summary: {
      passagesCount: passages.length,
      paragraphsCount: totalParagraphs,
      questionGroupsCount: totalGroups,
      questionsCount: allQuestionNumbers.length,
      multipleChoiceGroups,
      matchingHeadingGroups,
      completionGroups,
      tfngGroups,
      typeCounts,
    },
    passageStatuses,
  };
}

/**
 * Parses a plain-text Answer Key pasted separately by the administrator.
 * Supports:
 *   - Bare sequential lines: "TRUE\nFALSE\nNOT GIVEN"
 *   - Numbered lines: "1. TRUE", "6: piano", "12-13: A, D"
 *   - Optional explanations separated by `|`: "1. TRUE | Paragraph 1 says..."
 */
export function parseAnswerKeyText(rawText) {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const map = {};
  let autoIndex = 1;

  for (const line of lines) {
    const [answerPart, explanationPart] = line.split('|').map((s) => s.trim());

    // Range line: "12-13: A, D"
    const rangeMatch = answerPart.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*[:.)]\s*(.+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      const values = rangeMatch[3].split(/[,;/]+/).map((v) => v.trim()).filter(Boolean);
      for (let q = start; q <= end; q++) {
        map[q] = {
          answer: values.join(', '),
          answersList: values,
          explanation: explanationPart || '',
        };
      }
      autoIndex = end + 1;
      continue;
    }

    // Numbered line: "1. TRUE" or "6) piano"
    const numMatch = answerPart.match(/^(\d{1,2})\s*[:.)]\s*(.+)$/);
    if (numMatch) {
      const q = Number(numMatch[1]);
      const val = numMatch[2].trim();
      map[q] = {
        answer: val,
        answersList: val.includes('/') ? val.split('/').map((s) => s.trim()).filter(Boolean) : [val],
        explanation: explanationPart || '',
      };
      autoIndex = q + 1;
      continue;
    }

    // Bare sequential answer line
    map[autoIndex] = {
      answer: answerPart,
      answersList: answerPart.includes('/')
        ? answerPart.split('/').map((s) => s.trim()).filter(Boolean)
        : [answerPart],
      explanation: explanationPart || '',
    };
    autoIndex += 1;
  }

  return map;
}
