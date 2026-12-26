/**
 * Fetches Reading practice dashboard data for the authenticated student.
 * Only published tests are returned (enforced by both query and RLS).
 */
export async function getReadingDashboardData(supabase, userId) {
  const [testsRes, attemptsRes] = await Promise.all([
    supabase
      .from('reading_tests')
      .select('id, title, description, difficulty, test_type, duration_minutes, total_questions, created_at')
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('reading_attempts')
      .select(
        'id, test_id, status, started_at, submitted_at, duration_seconds, raw_score, correct_answers, incorrect_answers, unanswered, estimated_band, reading_tests ( title, difficulty, total_questions )'
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
  ]);

  const tests = testsRes.data || [];
  const attempts = attemptsRes.data || [];

  const completedAttempts = attempts.filter((a) => a.status === 'completed');
  const inProgressAttempts = attempts.filter((a) => a.status === 'in_progress');

  const banded = completedAttempts.filter(
    (a) => a.estimated_band !== null && a.estimated_band !== undefined
  );
  const averageBand =
    banded.length > 0
      ? Number(
          (banded.reduce((sum, a) => sum + Number(a.estimated_band), 0) / banded.length).toFixed(1)
        )
      : null;

  // Map latest attempt status per test
  const attemptsByTest = {};
  for (const att of attempts) {
    if (!attemptsByTest[att.test_id]) {
      attemptsByTest[att.test_id] = att;
    }
  }

  const chartData = [...completedAttempts]
    .reverse()
    .slice(-10)
    .map((a, idx) => ({
      label: `#${idx + 1}`,
      title: a.reading_tests?.title || 'Reading Test',
      rawScore: a.raw_score || 0,
      band: a.estimated_band !== null ? Number(a.estimated_band) : null,
      date: a.submitted_at ? a.submitted_at.slice(0, 10) : '',
    }));

  return {
    tests: tests.map((t) => ({
      ...t,
      latestAttempt: attemptsByTest[t.id] || null,
    })),
    attempts,
    completedCount: completedAttempts.length,
    inProgressCount: inProgressAttempts.length,
    averageBand,
    chartData,
  };
}

/**
 * Fetches a published reading test with passages & questions (NO answer keys!).
 */
export async function getReadingTestForExam(supabase, testId) {
  const { data: test, error: testError } = await supabase
    .from('reading_tests')
    .select('id, title, description, difficulty, test_type, duration_minutes, total_questions, is_published')
    .eq('id', testId)
    .maybeSingle();

  if (testError || !test) return null;

  const { data: passages } = await supabase
    .from('reading_passages')
    .select('id, test_id, title, subtitle, content, content_format, image_url, passage_order')
    .eq('test_id', testId)
    .order('passage_order', { ascending: true });

  const passageIds = (passages || []).map((p) => p.id);
  let questions = [];
  if (passageIds.length > 0) {
    const { data: qData } = await supabase
      .from('reading_questions')
      .select('id, passage_id, question_type, question_group_instructions, question_text, options, image_url, question_order')
      .in('passage_id', passageIds)
      .order('question_order', { ascending: true });
    questions = qData || [];
  }

  return {
    test,
    passages: passages || [],
    questions,
  };
}
