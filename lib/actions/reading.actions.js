'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/services/auth.service';

/**
 * Starts a new in-progress reading attempt or resumes the existing in-progress one.
 */
export async function startOrResumeAttemptAction(testId) {
  const { supabase, user } = await requireUser();

  const { data: existing } = await supabase
    .from('reading_attempts')
    .select('id, started_at, flagged_questions, highlights, status')
    .eq('user_id', user.id)
    .eq('test_id', testId)
    .eq('status', 'in_progress')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    const { data: responses } = await supabase
      .from('reading_responses')
      .select('question_id, user_answer')
      .eq('attempt_id', existing.id);

    const responseMap = {};
    for (const r of responses || []) {
      responseMap[r.question_id] =
        typeof r.user_answer === 'string' ? r.user_answer : r.user_answer ?? '';
    }

    return { ok: true, attempt: existing, responses: responseMap };
  }

  const { data: created, error } = await supabase
    .from('reading_attempts')
    .insert({
      user_id: user.id,
      test_id: testId,
      status: 'in_progress',
      started_at: new Date().toISOString(),
    })
    .select('id, started_at, flagged_questions, highlights, status')
    .single();

  if (error) {
    return { ok: false, error: error.message || 'Could not start reading attempt.' };
  }

  return { ok: true, attempt: created, responses: {} };
}

/**
 * Autosaves a single question response for an in-progress reading attempt.
 */
export async function saveReadingResponseAction(attemptId, questionId, userAnswer) {
  const { supabase } = await requireUser();

  const { error } = await supabase.from('reading_responses').upsert(
    {
      attempt_id: attemptId,
      question_id: questionId,
      user_answer: userAnswer,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'attempt_id,question_id' }
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Saves flagged question IDs and passage text highlights.
 */
export async function saveAttemptMetaAction(attemptId, { flaggedQuestions, highlights }) {
  const { supabase, user } = await requireUser();

  const update = { updated_at: new Date().toISOString() };
  if (flaggedQuestions !== undefined) update.flagged_questions = flaggedQuestions;
  if (highlights !== undefined) update.highlights = highlights;

  const { error } = await supabase
    .from('reading_attempts')
    .update(update)
    .eq('id', attemptId)
    .eq('user_id', user.id)
    .eq('status', 'in_progress');

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Submits the reading attempt via the secure SECURITY DEFINER RPC.
 */
export async function submitReadingAttemptAction(attemptId) {
  const { supabase } = await requireUser();

  const { data, error } = await supabase.rpc('submit_reading_attempt', {
    p_attempt_id: attemptId,
  });

  if (error) {
    return { ok: false, error: error.message || 'Could not submit test.' };
  }

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/reading');
  revalidatePath(`/dashboard/reading/results/${attemptId}`);
  revalidatePath('/dashboard/analytics');
  revalidatePath('/dashboard/activity');
  revalidatePath('/dashboard/achievements');

  return { ok: true, result: data };
}
