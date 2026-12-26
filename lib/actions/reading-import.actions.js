'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/services/auth.service';
import {
  parseIeltsReadingText,
  validateParsedReadingTest,
} from '@/lib/parsers/ielts-reading-parser';

function formatSupabaseImportError(err) {
  const raw = [
    err?.message,
    err?.code && `code: ${err.code}`,
    err?.details,
    err?.hint,
  ]
    .filter(Boolean)
    .join(' | ');
  const msg = raw || 'Database error while saving import.';
  if (/relation .* does not exist/i.test(msg) || /column .* does not exist/i.test(msg) || err?.code === '42P01' || err?.code === 'PGRST205') {
    return `${msg} — Run supabase/ALL_IN_ONE_MIGRATIONS.sql in Supabase Dashboard → SQL Editor first.`;
  }
  if (/row-level security/i.test(msg) || /permission denied/i.test(msg) || /jwt|unauth|jws/i.test(msg)) {
    return `${msg} — Ensure Firebase Third-Party Auth (project: ielts-premium) is enabled in Supabase Dashboard → Authentication → Third-Party Auth, and you are signed in as sajjadjim15@gmail.com.`;
  }
  return msg;
}

/**
 * Server-side analysis of raw plain-text IELTS Reading test.
 * Enforces administrator access via verified JWT allowlist & DB role.
 */
export async function analyzeReadingTextAction(rawText, customTitle = '') {
  await requireAdmin();

  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Please paste your IELTS Reading test text first.' };
  }

  const { parsed, validationReport } = parseIeltsReadingText(rawText, customTitle);
  return { ok: true, parsed, validationReport };
}

/**
 * Saves a parsed IELTS Reading test as an unpublished draft in Supabase.
 * NEVER overwrites a previously published test when saving a new import.
 */
export async function saveReadingImportDraftAction({
  jobId = null,
  testId = null,
  title,
  description = '',
  difficulty = 'intermediate',
  testType = 'academic',
  durationMinutes = 60,
  originalText,
  parsedData,
}) {
  const { supabase, user } = await requireAdmin();

  if (!title || !title.trim()) {
    return { ok: false, error: 'Test title is required.' };
  }
  if (!parsedData?.passages || parsedData.passages.length === 0) {
    return { ok: false, error: 'At least one passage is required before saving.' };
  }

  const validationReport = validateParsedReadingTest(parsedData);
  const totalPassages = parsedData.passages.length;
  const totalQuestions = validationReport.summary.questionsCount;

  // Safeguard: never overwrite an already-published test from a new import
  let activeTestId = testId || null;
  if (activeTestId) {
    const { data: existingTest } = await supabase
      .from('reading_tests')
      .select('id, is_published')
      .eq('id', activeTestId)
      .maybeSingle();

    if (!existingTest || existingTest.is_published) {
      activeTestId = null;
    }
  }

  if (activeTestId) {
    const { error: updateErr } = await supabase
      .from('reading_tests')
      .update({
        title: title.trim(),
        description: description?.trim() || null,
        difficulty,
        test_type: testType,
        duration_minutes: Math.max(10, Number(durationMinutes) || 60),
        total_passages: totalPassages,
        total_questions: totalQuestions,
        status: 'draft',
        is_published: false,
      })
      .eq('id', activeTestId);

    if (updateErr) {
      return { ok: false, error: formatSupabaseImportError(updateErr) };
    }

    // Clear old passages on the draft before rewriting cleanly (cascades paragraphs/groups/questions)
    await supabase.from('reading_passages').delete().eq('test_id', activeTestId);
  } else {
    const { data: insertedTest, error: insertErr } = await supabase
      .from('reading_tests')
      .insert({
        title: title.trim(),
        description: description?.trim() || null,
        difficulty,
        test_type: testType,
        duration_minutes: Math.max(10, Number(durationMinutes) || 60),
        total_passages: totalPassages,
        total_questions: totalQuestions,
        status: 'draft',
        is_published: false,
        created_by: user.id,
      })
      .select('id')
      .single();

    if (insertErr) {
      return { ok: false, error: formatSupabaseImportError(insertErr) };
    }
    activeTestId = insertedTest.id;
  }

  // Insert passages, paragraphs, question groups, and questions
  for (let pIdx = 0; pIdx < parsedData.passages.length; pIdx++) {
    const p = parsedData.passages[pIdx];
    const passageNumber = Number(p.passageNumber) || pIdx + 1;

    const { data: insertedPassage, error: pErr } = await supabase
      .from('reading_passages')
      .insert({
        test_id: activeTestId,
        passage_number: passageNumber,
        passage_order: passageNumber,
        title: p.title?.trim() || `Passage ${passageNumber}`,
        content: p.content || '',
        content_format: 'plain',
      })
      .select('id')
      .single();

    if (pErr) {
      return { ok: false, error: `Passage ${passageNumber} error: ${pErr.message}` };
    }

    // Paragraphs
    if (Array.isArray(p.paragraphs) && p.paragraphs.length > 0) {
      const paragraphRows = p.paragraphs.map((para, idx) => ({
        passage_id: insertedPassage.id,
        paragraph_label: para.paragraphLabel || null,
        paragraph_order: idx + 1,
        content: para.content || '',
      }));
      const { error: paraErr } = await supabase
        .from('reading_paragraphs')
        .insert(paragraphRows);
      if (paraErr) {
        return { ok: false, error: `Paragraph insert error: ${paraErr.message}` };
      }
    }

    // Question groups & items
    const groups = p.questionGroups || [];
    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      const g = groups[gIdx];
      const { data: insertedGroup, error: gErr } = await supabase
        .from('reading_question_groups')
        .insert({
          test_id: activeTestId,
          passage_id: insertedPassage.id,
          group_start: Number(g.groupStart) || 1,
          group_end: Number(g.groupEnd) || Number(g.groupStart) || 1,
          question_type: g.questionType || 'short_answer',
          instructions: g.instructions || null,
          answer_limit: g.answerLimit || null,
          required_answers: Number(g.requiredAnswers) || 1,
          shared_options: g.sharedOptions || null,
          group_order: gIdx + 1,
        })
        .select('id')
        .single();

      if (gErr) {
        return { ok: false, error: `Question group error: ${gErr.message}` };
      }

      const items = g.items || [];
      if (items.length > 0) {
        const questionRows = items.map((item, qIdx) => {
          // Put shared group instructions only on the first question of the group for legacy UI display
          const optionsPayload =
            item.options && Array.isArray(item.options) && item.options.length > 0
              ? {
                  choices: item.options,
                  ...(g.answerLimit ? { word_limit: g.answerLimit } : {}),
                  ...(g.requiredAnswers > 1 ? { required_answers: g.requiredAnswers } : {}),
                }
              : g.sharedOptions
                ? {
                    choices: g.sharedOptions,
                    ...(g.answerLimit ? { word_limit: g.answerLimit } : {}),
                    ...(g.requiredAnswers > 1 ? { required_answers: g.requiredAnswers } : {}),
                  }
                : g.answerLimit
                  ? { word_limit: g.answerLimit }
                  : null;

          return {
            test_id: activeTestId,
            passage_id: insertedPassage.id,
            group_id: insertedGroup.id,
            question_type: g.questionType || 'short_answer',
            question_group_instructions:
              qIdx === 0 && g.instructions
                ? `Questions ${g.groupStart} - ${g.groupEnd}: ${g.instructions}`
                : null,
            question_number: Number(item.questionNumber),
            question_order: Number(item.questionNumber),
            question_text: item.questionText || '',
            options: optionsPayload,
          };
        });

        const { error: qErr } = await supabase
          .from('reading_questions')
          .insert(questionRows);
        if (qErr) {
          return { ok: false, error: `Question insert error: ${qErr.message}` };
        }
      }
    }
  }

  // Upsert reading_import_jobs record preserving original source text verbatim
  let savedJobId = jobId || null;
  if (savedJobId) {
    const { error: jErr } = await supabase
      .from('reading_import_jobs')
      .update({
        test_id: activeTestId,
        test_title: title.trim(),
        original_text: originalText || '',
        parsed_data: parsedData,
        validation_report: validationReport,
        import_status: 'draft',
      })
      .eq('id', savedJobId);
    if (jErr) savedJobId = null;
  }

  if (!savedJobId) {
    const { data: newJob } = await supabase
      .from('reading_import_jobs')
      .insert({
        admin_user_id: user.id,
        test_id: activeTestId,
        test_title: title.trim(),
        original_text: originalText || '',
        parsed_data: parsedData,
        validation_report: validationReport,
        import_status: 'draft',
      })
      .select('id')
      .single();
    savedJobId = newJob?.id || null;
  }

  revalidatePath('/admin');
  revalidatePath('/admin/reading');
  revalidatePath('/admin/reading/import/history');

  return {
    ok: true,
    testId: activeTestId,
    jobId: savedJobId,
    validationReport,
    message: 'Draft saved to Supabase successfully.',
  };
}

/**
 * Publishes a draft reading test after admin review.
 * Checks if answer keys exist; requires `practiceOnly: true` if keys aren't configured yet.
 */
export async function publishReadingTestAction(testId, { practiceOnly = false } = {}) {
  const { supabase } = await requireAdmin();

  const { data: questions } = await supabase
    .from('reading_questions')
    .select('id')
    .eq('test_id', testId);

  const qIds = (questions || []).map((q) => q.id);
  let keysCount = 0;
  if (qIds.length > 0) {
    const { count } = await supabase
      .from('reading_answer_keys')
      .select('question_id', { count: 'exact', head: true })
      .in('question_id', qIds);
    keysCount = count || 0;
  }

  const allKeysPresent = qIds.length > 0 && keysCount >= qIds.length;
  if (!allKeysPresent && !practiceOnly) {
    return {
      ok: false,
      needsConfirmation: true,
      error: `Only ${keysCount} of ${qIds.length} answer keys are configured. Add answer keys first or enable Practice-Only mode.`,
    };
  }

  const { error } = await supabase
    .from('reading_tests')
    .update({
      is_published: true,
      status: 'published',
      answer_key_verified: allKeysPresent,
      practice_only: !allKeysPresent && practiceOnly,
    })
    .eq('id', testId);

  if (error) {
    return { ok: false, error: error.message };
  }

  await supabase
    .from('reading_import_jobs')
    .update({ import_status: 'published' })
    .eq('test_id', testId);

  revalidatePath('/admin');
  revalidatePath('/admin/reading');
  revalidatePath('/admin/reading/import/history');
  revalidatePath('/dashboard/reading');
  revalidatePath('/dashboard/reading/tests');

  return {
    ok: true,
    message: allKeysPresent
      ? 'Reading test published with verified answer keys!'
      : 'Reading test published in Practice-Only mode (no automatic scoring until answer keys are added).',
  };
}

export async function unpublishReadingTestAction(testId) {
  const { supabase } = await requireAdmin();

  const { error } = await supabase
    .from('reading_tests')
    .update({ is_published: false, status: 'draft' })
    .eq('id', testId);

  if (error) return { ok: false, error: error.message };

  await supabase
    .from('reading_import_jobs')
    .update({ import_status: 'draft' })
    .eq('test_id', testId);

  revalidatePath('/admin');
  revalidatePath('/admin/reading');
  revalidatePath('/admin/reading/import/history');
  revalidatePath('/dashboard/reading');
  revalidatePath('/dashboard/reading/tests');
  return { ok: true };
}

export async function deleteReadingImportAction(jobId, testId = null) {
  const { supabase } = await requireAdmin();

  if (testId) {
    const { data: testRow } = await supabase
      .from('reading_tests')
      .select('is_published')
      .eq('id', testId)
      .maybeSingle();

    if (testRow?.is_published) {
      return {
        ok: false,
        error: 'Cannot delete a published test from Import History. Unpublish it first.',
      };
    }

    await supabase.from('reading_tests').delete().eq('id', testId);
  }

  const { error } = await supabase.from('reading_import_jobs').delete().eq('id', jobId);
  if (error) return { ok: false, error: error.message };

  revalidatePath('/admin');
  revalidatePath('/admin/reading');
  revalidatePath('/admin/reading/import/history');
  return { ok: true };
}

/**
 * Saves admin-verified answer keys & explanations into private `reading_answer_keys`.
 */
export async function saveAnswerKeysAction(testId, entries = []) {
  const { supabase } = await requireAdmin();

  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, error: 'No answer key entries to save.' };
  }

  const rows = entries
    .filter((e) => e.questionId && String(e.answer ?? '').trim().length > 0)
    .map((e) => {
      const raw = String(e.answer).trim();
      const answerJson =
        raw.includes(',') || raw.includes('/')
          ? raw
              .split(/[,/]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : raw;
      return {
        question_id: e.questionId,
        correct_answer: answerJson,
        explanation: e.explanation?.trim() || null,
        passage_reference: e.passageReference?.trim() || null,
        updated_at: new Date().toISOString(),
      };
    });

  if (rows.length > 0) {
    const { error } = await supabase
      .from('reading_answer_keys')
      .upsert(rows, { onConflict: 'question_id' });
    if (error) return { ok: false, error: error.message };
  }

  const { count: totalCount } = await supabase
    .from('reading_questions')
    .select('id', { count: 'exact', head: true })
    .eq('test_id', testId);

  const verified = (totalCount || 0) > 0 && rows.length >= (totalCount || 0);
  await supabase
    .from('reading_tests')
    .update({
      answer_key_verified: verified,
      practice_only: verified ? false : undefined,
    })
    .eq('id', testId);

  revalidatePath(`/admin/reading/${testId}/answers`);
  revalidatePath('/admin/reading');
  return {
    ok: true,
    savedCount: rows.length,
    verified,
    message: `Saved ${rows.length} answer key(s).${verified ? ' Answer key verified!' : ''}`,
  };
}
