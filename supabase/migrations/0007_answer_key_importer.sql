-- =============================================================================
-- BandPath IELTS Practice Platform - Reading Answer Key, Explanations & Quotes
-- Migration: 0007_answer_key_importer.sql
-- =============================================================================
-- Non-destructively extends existing public.reading_answer_keys (no duplicate
-- table) and adds public.reading_answer_imports for import history & audit trail.
-- Authorized Admin: sajjadjim15@gmail.com (enforced via public.is_admin()).
-- =============================================================================

-- 1. Extend existing reading_answer_keys table
ALTER TABLE public.reading_answer_keys
  ADD COLUMN IF NOT EXISTS reading_test_id UUID REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS passage_id UUID REFERENCES public.reading_passages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS question_number INTEGER,
  ADD COLUMN IF NOT EXISTS answer_text TEXT,
  ADD COLUMN IF NOT EXISTS answer_label TEXT,
  ADD COLUMN IF NOT EXISTS accepted_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS paragraph_reference TEXT,
  ADD COLUMN IF NOT EXISTS supporting_quote TEXT,
  ADD COLUMN IF NOT EXISTS original_text TEXT,
  ADD COLUMN IF NOT EXISTS answer_group_id TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'needs_review')),
  ADD COLUMN IF NOT EXISTS updated_by TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Backfill metadata on any existing answer key rows
UPDATE public.reading_answer_keys rak
SET reading_test_id = rp.test_id,
    passage_id = rq.passage_id,
    question_number = COALESCE(rq.question_number, rq.question_order),
    answer_text = COALESCE(
      rak.answer_text,
      CASE
        WHEN jsonb_typeof(rak.correct_answer) = 'string' THEN rak.correct_answer #>> '{}'
        ELSE rak.correct_answer::TEXT
      END
    ),
    accepted_answers = CASE
      WHEN jsonb_array_length(COALESCE(rak.accepted_answers, '[]'::jsonb)) > 0 THEN rak.accepted_answers
      WHEN jsonb_typeof(rak.correct_answer) = 'array' THEN rak.correct_answer
      WHEN jsonb_typeof(rak.correct_answer) = 'string' THEN jsonb_build_array(rak.correct_answer #>> '{}')
      ELSE '[]'::jsonb
    END
FROM public.reading_questions rq
JOIN public.reading_passages rp ON rp.id = rq.passage_id
WHERE rq.id = rak.question_id AND rak.reading_test_id IS NULL;

-- 2. Answer Key Import History & Audit Trail
CREATE TABLE IF NOT EXISTS public.reading_answer_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reading_test_id UUID NOT NULL REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  original_pasted_text TEXT NOT NULL,
  parsed_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  import_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (import_status IN ('draft', 'published')),
  created_by TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_reading_answer_keys_test ON public.reading_answer_keys(reading_test_id, question_number);
CREATE INDEX IF NOT EXISTS idx_reading_answer_keys_status ON public.reading_answer_keys(status);
CREATE INDEX IF NOT EXISTS idx_reading_answer_imports_test ON public.reading_answer_imports(reading_test_id, updated_at DESC);

-- 4. Trigger for updated_at
DROP TRIGGER IF EXISTS trg_reading_answer_imports_updated_at ON public.reading_answer_imports;
CREATE TRIGGER trg_reading_answer_imports_updated_at
  BEFORE UPDATE ON public.reading_answer_imports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. RLS (strictly admin-only — students NEVER access answer keys directly!)
ALTER TABLE public.reading_answer_imports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only admins manage reading answer imports" ON public.reading_answer_imports;
CREATE POLICY "Only admins manage reading answer imports"
  ON public.reading_answer_imports FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Upgrade submit_reading_attempt to score against published accepted_answers
CREATE OR REPLACE FUNCTION public.submit_reading_attempt(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id TEXT := public.current_user_id();
  v_attempt RECORD;
  v_test RECORD;
  v_q RECORD;
  v_user_answer_json JSONB;
  v_user_text TEXT;
  v_accepted JSONB;
  v_is_correct BOOLEAN;
  v_has_answer BOOLEAN;
  v_total_questions INTEGER := 0;
  v_correct INTEGER := 0;
  v_incorrect INTEGER := 0;
  v_unanswered INTEGER := 0;
  v_has_answer_keys BOOLEAN := FALSE;
  v_band NUMERIC(2,1) := NULL;
  v_mapping JSONB;
  v_entry JSONB;
  v_now TIMESTAMPTZ := NOW();
  v_duration_seconds INTEGER;
  v_xp_earned INTEGER := 0;
  v_candidate TEXT;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_attempt FROM public.reading_attempts WHERE id = p_attempt_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reading attempt not found.'; END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'attempt_id', v_attempt.id, 'status', v_attempt.status,
      'raw_score', v_attempt.raw_score, 'estimated_band', v_attempt.estimated_band
    );
  END IF;

  SELECT * INTO v_test FROM public.reading_tests WHERE id = v_attempt.test_id;

  FOR v_q IN
    SELECT
      rq.id,
      CASE
        WHEN rak.status = 'published' AND jsonb_array_length(COALESCE(rak.accepted_answers, '[]'::jsonb)) > 0
          THEN rak.accepted_answers
        WHEN rak.status = 'published'
          THEN rak.correct_answer
        ELSE NULL
      END AS effective_answers
    FROM public.reading_questions rq
    JOIN public.reading_passages rp ON rp.id = rq.passage_id
    LEFT JOIN public.reading_answer_keys rak ON rak.question_id = rq.id
    WHERE rp.test_id = v_attempt.test_id
    ORDER BY rp.passage_order, rq.question_order
  LOOP
    v_total_questions := v_total_questions + 1;
    IF v_q.effective_answers IS NOT NULL THEN v_has_answer_keys := TRUE; END IF;

    SELECT user_answer INTO v_user_answer_json
    FROM public.reading_responses
    WHERE attempt_id = p_attempt_id AND question_id = v_q.id;

    v_user_text := CASE
      WHEN v_user_answer_json IS NULL THEN ''
      WHEN jsonb_typeof(v_user_answer_json) = 'string' THEN v_user_answer_json #>> '{}'
      ELSE COALESCE(v_user_answer_json::TEXT, '')
    END;
    v_has_answer := length(trim(v_user_text)) > 0;

    IF NOT v_has_answer THEN
      v_unanswered := v_unanswered + 1;
      v_is_correct := FALSE;
    ELSIF v_q.effective_answers IS NULL THEN
      v_is_correct := NULL;
    ELSE
      v_accepted := v_q.effective_answers;
      v_is_correct := FALSE;
      IF jsonb_typeof(v_accepted) = 'string' THEN
        v_is_correct := public.normalize_ielts_answer(v_user_text) = public.normalize_ielts_answer(v_accepted #>> '{}');
      ELSIF jsonb_typeof(v_accepted) = 'array' THEN
        FOR v_candidate IN SELECT jsonb_array_elements_text(v_accepted) LOOP
          IF public.normalize_ielts_answer(v_user_text) = public.normalize_ielts_answer(v_candidate) THEN
            v_is_correct := TRUE;
            EXIT;
          END IF;
        END LOOP;
      END IF;
      IF v_is_correct THEN v_correct := v_correct + 1; ELSE v_incorrect := v_incorrect + 1; END IF;
    END IF;

    INSERT INTO public.reading_responses (attempt_id, question_id, user_answer, is_correct)
    VALUES (p_attempt_id, v_q.id, v_user_answer_json, v_is_correct)
    ON CONFLICT (attempt_id, question_id) DO UPDATE SET is_correct = EXCLUDED.is_correct, updated_at = NOW();
  END LOOP;

  IF v_has_answer_keys AND v_total_questions > 0 THEN
    SELECT mapping INTO v_mapping FROM public.band_conversion_tables WHERE id = v_test.conversion_table_id;
    IF v_mapping IS NULL THEN
      SELECT mapping INTO v_mapping
      FROM public.band_conversion_tables
      WHERE module = 'reading' AND test_type = v_test.test_type AND is_default = TRUE
      LIMIT 1;
    END IF;
    IF v_mapping IS NOT NULL THEN
      FOR v_entry IN SELECT jsonb_array_elements(v_mapping) LOOP
        IF v_correct >= (v_entry ->> 'min')::INTEGER AND v_correct <= (v_entry ->> 'max')::INTEGER THEN
          v_band := (v_entry ->> 'band')::NUMERIC(2,1);
          EXIT;
        END IF;
      END LOOP;
    END IF;
  END IF;

  v_duration_seconds := GREATEST(1, LEAST(COALESCE(v_test.duration_minutes, 60) * 60 + 60, EXTRACT(EPOCH FROM (v_now - v_attempt.started_at))::INTEGER));

  UPDATE public.reading_attempts
  SET status = 'completed', submitted_at = v_now, duration_seconds = v_duration_seconds,
      correct_answers = v_correct, incorrect_answers = v_incorrect, unanswered = v_unanswered,
      raw_score = v_correct, estimated_band = v_band, updated_at = v_now
  WHERE id = p_attempt_id;

  v_xp_earned := public.award_xp_internal(v_user_id, 'reading_completed', p_attempt_id::TEXT);
  IF v_xp_earned > 0 THEN
    INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
    VALUES (
      v_user_id,
      format('Reading Test Completed (+%s XP)', v_xp_earned),
      format('You finished "%s". Review your answers and explanations anytime.', COALESCE(v_test.title, 'Reading Test')),
      'xp',
      format('/dashboard/reading/results/%s', p_attempt_id)
    );
  END IF;

  PERFORM public.record_qualifying_activity_internal(
    v_user_id, 'reading', 'reading_test', p_attempt_id::TEXT, v_attempt.started_at, v_now, v_duration_seconds,
    (v_has_answer_keys AND v_total_questions > 0 AND v_correct = v_total_questions)
  );

  RETURN jsonb_build_object(
    'attempt_id', p_attempt_id, 'status', 'completed', 'total_questions', v_total_questions,
    'correct_answers', v_correct, 'incorrect_answers', v_incorrect, 'unanswered', v_unanswered,
    'raw_score', v_correct, 'estimated_band', v_band, 'xp_earned', v_xp_earned
  );
END;
$$;

-- 7. Upgrade get_reading_attempt_review to return labels, paragraph refs & quotes (ONLY after submission!)
CREATE OR REPLACE FUNCTION public.get_reading_attempt_review(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id TEXT := public.current_user_id();
  v_attempt RECORD;
  v_questions JSONB;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT * INTO v_attempt FROM public.reading_attempts WHERE id = p_attempt_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Attempt not found.'; END IF;
  IF v_attempt.user_id <> v_user_id AND NOT public.is_admin() THEN RAISE EXCEPTION 'Unauthorized.'; END IF;
  IF v_attempt.status = 'in_progress' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Cannot reveal answer keys before test submission.';
  END IF;

  SELECT COALESCE(jsonb_agg(item ORDER BY passage_order, question_order), '[]'::jsonb)
  INTO v_questions
  FROM (
    SELECT rp.passage_order, rq.question_order,
      jsonb_build_object(
        'question_id', rq.id,
        'passage_id', rp.id,
        'passage_title', rp.title,
        'passage_order', rp.passage_order,
        'question_order', rq.question_order,
        'question_type', rq.question_type,
        'question_text', rq.question_text,
        'options', rq.options,
        'user_answer', rr.user_answer,
        'is_correct', rr.is_correct,
        'correct_answer', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.correct_answer ELSE NULL END,
        'answer_text', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.answer_text ELSE NULL END,
        'answer_label', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.answer_label ELSE NULL END,
        'accepted_answers', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.accepted_answers ELSE NULL END,
        'explanation', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.explanation ELSE NULL END,
        'passage_reference', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.passage_reference ELSE NULL END,
        'paragraph_reference', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.paragraph_reference ELSE NULL END,
        'supporting_quote', CASE WHEN rak.status = 'published' OR public.is_admin() THEN rak.supporting_quote ELSE NULL END
      ) AS item
    FROM public.reading_questions rq
    JOIN public.reading_passages rp ON rp.id = rq.passage_id
    LEFT JOIN public.reading_responses rr ON rr.question_id = rq.id AND rr.attempt_id = p_attempt_id
    LEFT JOIN public.reading_answer_keys rak ON rak.question_id = rq.id
    WHERE rp.test_id = v_attempt.test_id
  ) sub;

  RETURN jsonb_build_object('attempt', to_jsonb(v_attempt), 'questions', v_questions);
END;
$$;
