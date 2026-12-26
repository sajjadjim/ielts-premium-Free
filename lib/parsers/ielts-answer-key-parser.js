/**
 * Deterministic Plain-Text IELTS Reading Answer Key, Explanations & References Parser
 * ------------------------------------------------------------------------------------
 * STRICT RULES:
 * - Zero invented answers, labels, explanations, paragraph numbers, or quotes.
 * - Preserves full explanations and supporting quotations verbatim.
 * - Handles individual answers, alternative acceptable answers (`(or: ...)` / `/`),
 *   grouped diagram-label answers (`7–9. Answers (Diagram Labeling):`),
 *   and multi-answer groups (`12–13. Answers: A and C`) flagged for admin review.
 */

const PASSAGE_HEADER_RE = /^(?:READING\s+)?PASSAGE\s+(\d+)\s*[:\-–—.]\s*(.+?)\s*$/i;
const SEPARATOR_RE = /^[=\-_─━*]{5,}\s*$/;
const RANGE_HEADER_RE = /^(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})[.)]\s*(?:Answers?(?:\s*\(([^)]+)\))?\s*[:\-–—]?\s*(.*))$/i;
const SINGLE_HEADER_RE = /^(\d{1,2})[.)]\s*(?:Answers?\s*[:\-–—]\s*)?(.+)$/i;
const EXPLANATION_RE = /^Explanations?\s*[:\-–—]\s*(.*)$/i;
const REFERENCE_RE = /^(?:Passage\s+)?Ref(?:erence)?s?\s*[:\-–—]\s*(.*)$/i;
const BULLET_RE = /^[-•*]\s+(.+)$/;

function isBlank(line) {
  return !line || !line.trim();
}

function isSeparator(line) {
  return SEPARATOR_RE.test(line.trim());
}

function uniqueStrings(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Parses an answer string into:
 *   - answerText: primary answer
 *   - answerLabel: optional label from parentheses, e.g. "Greek system"
 *   - acceptedAnswers: deduplicated list of acceptable matches
 */
export function parseSingleAnswerValue(rawAnswer) {
  const raw = String(rawAnswer || '').trim();
  if (!raw) {
    return { answerText: '', answerLabel: '', acceptedAnswers: [] };
  }

  // Pattern 1: "1 billion years (or: one billion years)" or "foo (or bar)"
  const orMatch = raw.match(/^(.+?)\s*\(\s*or\s*:?\s*(.+?)\s*\)\s*$/i);
  if (orMatch) {
    const primary = orMatch[1].trim();
    const alts = orMatch[2]
      .split(/\s*(?:\/|\bor\b|,)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      answerText: primary,
      answerLabel: '',
      acceptedAnswers: uniqueStrings([primary, ...alts]),
    };
  }

  // Pattern 2: "B (Greek system)" or "FALSE (explanation note)"
  const labelMatch = raw.match(/^([^()]+?)\s*\(\s*([^()]+?)\s*\)\s*$/);
  if (labelMatch) {
    const primary = labelMatch[1].trim();
    const label = labelMatch[2].trim();
    return {
      answerText: primary,
      answerLabel: label,
      acceptedAnswers: uniqueStrings([primary, label]),
    };
  }

  // Pattern 3: slash-separated alternatives "thermostat / sensor"
  if (raw.includes('/')) {
    const parts = raw
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      answerText: raw,
      answerLabel: '',
      acceptedAnswers: uniqueStrings([raw, ...parts]),
    };
  }

  return {
    answerText: raw,
    answerLabel: '',
    acceptedAnswers: [raw],
  };
}

/**
 * Splits a Passage Reference line verbatim into paragraphReference and supportingQuote.
 * Example:
 *   `Paragraph 3 - "However, these systems were only found..."`
 *   -> { passageReference: raw, paragraphReference: "Paragraph 3", supportingQuote: "However, these systems were only found..." }
 */
export function parsePassageReferenceLine(rawRef) {
  const full = String(rawRef || '').trim();
  if (!full) {
    return { passageReference: '', paragraphReference: '', supportingQuote: '' };
  }

  // Match optional quote enclosed in straight or curly double quotes
  const quoteMatch = full.match(/["“]([\s\S]+)["”]/);
  const supportingQuote = quoteMatch ? quoteMatch[1].trim() : '';

  // Match paragraph number or letter (e.g., "Paragraph 3", "Paragraph E", "Para 2")
  const paraMatch = full.match(/\b((?:Paragraph|Para\.?|Section)\s+[A-Z0-9]+)\b/i);
  const paragraphReference = paraMatch ? paraMatch[1].trim() : '';

  return {
    passageReference: full,
    paragraphReference,
    supportingQuote,
  };
}

/**
 * Main Entry Point: Parses plain-text Answer Key, Explanations & Passage References.
 */
export function parseAnswerKeyDocument(rawText) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  let testTitle = '';
  let currentPassageNumber = null;
  let currentPassageTitle = '';
  const passagesFound = [];
  const entries = [];
  const unexpectedLines = [];

  let activeBlock = null; // collects explanation/reference/bullets for current entry or group
  let activeField = null; // 'explanation' | 'reference' | 'bullets' | null

  const flushActiveBlock = () => {
    if (!activeBlock) return;

    if (activeBlock.kind === 'single') {
      const refParsed = parsePassageReferenceLine(activeBlock.referenceLines.join(' '));
      entries.push({
        questionNumber: activeBlock.questionNumber,
        passageNumber: activeBlock.passageNumber,
        passageTitle: activeBlock.passageTitle,
        answerText: activeBlock.parsedAnswer.answerText,
        answerLabel: activeBlock.parsedAnswer.answerLabel,
        acceptedAnswers: activeBlock.parsedAnswer.acceptedAnswers,
        explanation: activeBlock.explanationLines.join(' ').trim(),
        passageReference: refParsed.passageReference,
        paragraphReference: refParsed.paragraphReference,
        supportingQuote: refParsed.supportingQuote,
        originalText: activeBlock.originalLines.join('\n').trim(),
        answerGroupId: null,
        needsReview: false,
        reviewReason: '',
      });
    } else if (activeBlock.kind === 'range') {
      const groupId = `${activeBlock.start}-${activeBlock.end}`;
      const expectedCount = activeBlock.end - activeBlock.start + 1;
      const isMultipleChoiceGroup =
        /multiple/i.test(activeBlock.groupLabel || '') ||
        (/^[A-Z](?:\s*(?:,|and|&)\s*[A-Z])+$/i.test(activeBlock.inlineValue || '') &&
          activeBlock.bullets.length === 0);

      const refParsed = parsePassageReferenceLine(activeBlock.referenceLines.join(' '));
      const sharedExplanation = activeBlock.explanationLines.join(' ').trim();
      const rawTextBlock = activeBlock.originalLines.join('\n').trim();

      // Case A: Bullet list or comma-separated sequential items (e.g. Diagram Labeling 7-9)
      const listItems =
        activeBlock.bullets.length > 0
          ? activeBlock.bullets
          : !isMultipleChoiceGroup && activeBlock.inlineValue
            ? activeBlock.inlineValue
                .split(/\s*,\s*/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];

      if (!isMultipleChoiceGroup && listItems.length > 0) {
        const countMismatch = listItems.length !== expectedCount;
        for (let i = 0; i < expectedCount; i++) {
          const qNum = activeBlock.start + i;
          const itemRaw = listItems[i] || '';
          const parsedItem = parseSingleAnswerValue(itemRaw);
          entries.push({
            questionNumber: qNum,
            passageNumber: activeBlock.passageNumber,
            passageTitle: activeBlock.passageTitle,
            answerText: parsedItem.answerText,
            answerLabel: parsedItem.answerLabel,
            acceptedAnswers: parsedItem.acceptedAnswers,
            explanation: sharedExplanation,
            passageReference: refParsed.passageReference,
            paragraphReference: refParsed.paragraphReference,
            supportingQuote: refParsed.supportingQuote,
            originalText: rawTextBlock,
            answerGroupId: groupId,
            needsReview: countMismatch || !itemRaw,
            reviewReason: countMismatch
              ? `Grouped range ${groupId} expects ${expectedCount} answers, found ${listItems.length}.`
              : !itemRaw
                ? `Missing item for Question ${qNum} in range ${groupId}.`
                : '',
          });
        }
      } else {
        // Case B: Multiple-answer group (e.g. "12–13. Answers: A and C")
        // Preserve grouping and flag for explicit admin confirmation!
        const letters = (activeBlock.inlineValue || '')
          .split(/\s*(?:,|\/|\band\b|&)\s*/i)
          .map((s) => s.trim())
          .filter(Boolean);
        const joinedLabel = letters.join(', ');
        for (let qNum = activeBlock.start; qNum <= activeBlock.end; qNum++) {
          entries.push({
            questionNumber: qNum,
            passageNumber: activeBlock.passageNumber,
            passageTitle: activeBlock.passageTitle,
            answerText: joinedLabel || activeBlock.inlineValue || '',
            answerLabel: activeBlock.groupLabel || '',
            acceptedAnswers: uniqueStrings(letters.length > 0 ? letters : [activeBlock.inlineValue]),
            explanation: sharedExplanation,
            passageReference: refParsed.passageReference,
            paragraphReference: refParsed.paragraphReference,
            supportingQuote: refParsed.supportingQuote,
            originalText: rawTextBlock,
            answerGroupId: groupId,
            needsReview: true,
            reviewReason: `Grouped multi-answer (${groupId}: ${joinedLabel || 'unspecified'}). Confirm exact mapping before publishing.`,
          });
        }
      }
    }

    activeBlock = null;
    activeField = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (isBlank(trimmed) || isSeparator(trimmed)) {
      continue;
    }

    // Passage Header
    const pMatch = trimmed.match(PASSAGE_HEADER_RE);
    if (pMatch) {
      flushActiveBlock();
      currentPassageNumber = Number(pMatch[1]);
      currentPassageTitle = pMatch[2].trim();
      if (!passagesFound.some((p) => p.passageNumber === currentPassageNumber)) {
        passagesFound.push({
          passageNumber: currentPassageNumber,
          title: currentPassageTitle,
        });
      }
      continue;
    }

    // Title before first passage/question
    if (!currentPassageNumber && !activeBlock && entries.length === 0 && !testTitle) {
      if (!RANGE_HEADER_RE.test(trimmed) && !SINGLE_HEADER_RE.test(trimmed)) {
        testTitle = trimmed;
        continue;
      }
    }

    // Explanation line
    const expMatch = trimmed.match(EXPLANATION_RE);
    if (expMatch && activeBlock) {
      activeField = 'explanation';
      activeBlock.originalLines.push(rawLine);
      if (expMatch[1].trim()) activeBlock.explanationLines.push(expMatch[1].trim());
      continue;
    }

    // Passage Reference line
    const refMatch = trimmed.match(REFERENCE_RE);
    if (refMatch && activeBlock) {
      activeField = 'reference';
      activeBlock.originalLines.push(rawLine);
      if (refMatch[1].trim()) activeBlock.referenceLines.push(refMatch[1].trim());
      continue;
    }

    // Bullet item inside grouped range (e.g. "- thermostat / sensor")
    const bulletMatch = trimmed.match(BULLET_RE);
    if (bulletMatch && activeBlock && activeBlock.kind === 'range') {
      activeField = 'bullets';
      activeBlock.originalLines.push(rawLine);
      activeBlock.bullets.push(bulletMatch[1].trim());
      continue;
    }

    // Grouped range header (e.g. "7–9. Answers (Diagram Labeling):" or "12–13. Answers: A and C")
    const rangeMatch = trimmed.match(RANGE_HEADER_RE);
    if (rangeMatch) {
      flushActiveBlock();
      activeBlock = {
        kind: 'range',
        start: Number(rangeMatch[1]),
        end: Number(rangeMatch[2]),
        groupLabel: (rangeMatch[3] || '').trim(),
        inlineValue: (rangeMatch[4] || '').trim(),
        passageNumber: currentPassageNumber,
        passageTitle: currentPassageTitle,
        bullets: [],
        explanationLines: [],
        referenceLines: [],
        originalLines: [rawLine],
      };
      activeField = 'bullets';
      continue;
    }

    // Single question answer header (e.g. "1. Answer: B (Greek system)")
    const singleMatch = trimmed.match(SINGLE_HEADER_RE);
    if (singleMatch) {
      const qNum = Number(singleMatch[1]);
      if (qNum >= 1 && qNum <= 60) {
        flushActiveBlock();
        activeBlock = {
          kind: 'single',
          questionNumber: qNum,
          passageNumber: currentPassageNumber,
          passageTitle: currentPassageTitle,
          parsedAnswer: parseSingleAnswerValue(singleMatch[2]),
          explanationLines: [],
          referenceLines: [],
          originalLines: [rawLine],
        };
        activeField = null;
        continue;
      }
    }

    // Continuation line for explanation/reference
    if (activeBlock && activeField === 'explanation') {
      activeBlock.originalLines.push(rawLine);
      activeBlock.explanationLines.push(trimmed);
      continue;
    }
    if (activeBlock && activeField === 'reference') {
      activeBlock.originalLines.push(rawLine);
      activeBlock.referenceLines.push(trimmed);
      continue;
    }

    unexpectedLines.push({ lineNumber: i + 1, text: trimmed });
  }

  flushActiveBlock();

  return {
    testTitle,
    passagesFound,
    entries,
    unexpectedLines,
  };
}

/**
 * Matches parsed answer entries against the selected test's existing Reading questions
 * and computes a full validation summary.
 */
export function validateAndMatchAnswerKeys(parsedDoc, existingPassages = [], existingQuestions = []) {
  const passageById = Object.fromEntries(existingPassages.map((p) => [p.id, p]));
  const questionByNum = new Map();
  for (const q of existingQuestions) {
    const num = Number(q.question_number || q.question_order);
    questionByNum.set(num, q);
  }

  const seenCounts = new Map();
  for (const e of parsedDoc.entries || []) {
    seenCounts.set(e.questionNumber, (seenCounts.get(e.questionNumber) || 0) + 1);
  }

  const duplicates = [];
  for (const [num, count] of seenCounts.entries()) {
    if (count > 1) duplicates.push(num);
  }

  const matchedEntries = [];
  const unmatchedAnswers = [];
  const passageMismatches = [];

  for (const entry of parsedDoc.entries || []) {
    const targetQ = questionByNum.get(Number(entry.questionNumber));
    const isDuplicate = seenCounts.get(entry.questionNumber) > 1;

    if (!targetQ) {
      unmatchedAnswers.push(entry.questionNumber);
      matchedEntries.push({
        ...entry,
        questionId: null,
        passageId: null,
        isDuplicate,
        isMatched: false,
        passageMismatch: false,
        status: 'error',
      });
      continue;
    }

    const dbPassage = passageById[targetQ.passage_id];
    const dbPassageNum = dbPassage ? Number(dbPassage.passage_number || dbPassage.passage_order) : null;
    const passageMismatch =
      Boolean(entry.passageNumber) && dbPassageNum !== null && Number(entry.passageNumber) !== dbPassageNum;

    if (passageMismatch) {
      passageMismatches.push({
        questionNumber: entry.questionNumber,
        importedPassage: entry.passageNumber,
        existingPassage: dbPassageNum,
      });
    }

    const missingExplanation = !entry.explanation || !entry.explanation.trim();
    const missingReference = !entry.passageReference || !entry.passageReference.trim();

    let status = 'valid';
    if (isDuplicate || passageMismatch) status = 'error';
    else if (entry.needsReview) status = 'needs_review';
    else if (missingExplanation || missingReference) status = 'warning';

    matchedEntries.push({
      ...entry,
      questionId: targetQ.id,
      passageId: targetQ.passage_id,
      passageNumber: entry.passageNumber || dbPassageNum,
      passageTitle: entry.passageTitle || dbPassage?.title || '',
      isDuplicate,
      isMatched: true,
      passageMismatch,
      missingExplanation,
      missingReference,
      status,
    });
  }

  const missingQuestions = existingQuestions
    .map((q) => Number(q.question_number || q.question_order))
    .filter((num) => !seenCounts.has(num))
    .sort((a, b) => a - b);

  const needsReviewCount = matchedEntries.filter((e) => e.needsReview).length;
  const missingExplanationsCount = matchedEntries.filter((e) => e.isMatched && e.missingExplanation).length;
  const missingReferencesCount = matchedEntries.filter((e) => e.isMatched && e.missingReference).length;
  const matchedCount = matchedEntries.filter((e) => e.isMatched).length;

  const hasCriticalErrors =
    duplicates.length > 0 || unmatchedAnswers.length > 0 || passageMismatches.length > 0;

  return {
    entries: matchedEntries,
    validationReport: {
      totalPassages: existingPassages.length || parsedDoc.passagesFound?.length || 0,
      totalQuestionsInTest: existingQuestions.length,
      totalEntriesParsed: matchedEntries.length,
      matchedCount,
      missingQuestions,
      duplicates: duplicates.sort((a, b) => a - b),
      unmatchedAnswers: unmatchedAnswers.sort((a, b) => a - b),
      passageMismatches,
      needsReviewCount,
      missingExplanationsCount,
      missingReferencesCount,
      unexpectedLines: parsedDoc.unexpectedLines || [],
      hasCriticalErrors,
      canPublishStrict:
        !hasCriticalErrors &&
        missingQuestions.length === 0 &&
        needsReviewCount === 0,
    },
  };
}
