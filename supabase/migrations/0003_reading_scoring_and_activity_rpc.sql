-- =============================================================================
-- BandPath IELTS Practice Platform - Reading Scoring, Streaks & XP Engine
-- Migration: 0003_reading_scoring_and_activity_rpc.sql
-- =============================================================================

-- Helper: Calculate level from total XP (mirrors lib/constants/platform.js)
CREATE OR REPLACE FUNCTION public.calculate_level(p_xp INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_xp >= 2200 THEN RETURN 6;
  ELSIF p_xp >= 1400 THEN RETURN 5;
  ELSIF p_xp >= 800 THEN RETURN 4;
  ELSIF p_xp >= 400 THEN RETURN 3;
  ELSIF p_xp >= 150 THEN RETURN 2;
  ELSE RETURN 1;
  END IF;
END;
$$;

-- Helper: Award XP idempotently (prevents duplicate rewards for same reference)
CREATE OR REPLACE FUNCTION public.award_xp_internal(
  p_user_id UUID,
  p_action_key TEXT,
  p_reference_id TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_xp INTEGER;
  v_inserted_id UUID;
  v_new_total INTEGER;
  v_new_level INTEGER;
BEGIN
  SELECT xp_amount INTO v_xp FROM public.reward_config WHERE action_key = p_action_key;
  IF v_xp IS NULL OR v_xp <= 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.reward_transactions (user_id, activity_reference, activity_type, xp_earned)
  VALUES (p_user_id, p_reference_id, p_action_key, v_xp)
  ON CONFLICT (user_id, activity_type, activity_reference) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN 0;
  END IF;

  INSERT INTO public.user_rewards (user_id, total_xp, current_level)
  VALUES (p_user_id, v_xp, public.calculate_level(v_xp))
  ON CONFLICT (user_id) DO UPDATE
    SET total_xp = public.user_rewards.total_xp + v_xp,
        current_level = public.calculate_level(public.user_rewards.total_xp + v_xp),
        updated_at = NOW()
  RETURNING total_xp, current_level INTO v_new_total, v_new_level;

  RETURN v_xp;
END;
$$;

-- Helper: Record qualifying study session, update daily activity, streak, XP & achievements
CREATE OR REPLACE FUNCTION public.record_qualifying_activity_internal(
  p_user_id UUID,
  p_module TEXT,
  p_activity_type TEXT,
  p_reference_id TEXT,
  p_started_at TIMESTAMPTZ,
  p_ended_at TIMESTAMPTZ,
  p_duration_seconds INTEGER,
  p_perfect_reading BOOLEAN DEFAULT FALSE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT;
  v_goal_minutes INTEGER;
  v_local_date DATE;
  v_local_hour INTEGER;
  v_session_id UUID;
  v_duration_minutes INTEGER;
  v_daily_minutes INTEGER;
  v_daily_sessions INTEGER;
  v_streak RECORD;
  v_new_streak INTEGER;
  v_new_longest INTEGER;
  v_new_active_days INTEGER;
  v_total_sessions INTEGER;
  v_total_reading INTEGER;
  v_total_writing INTEGER;
  v_ach RECORD;
  v_unlocked_id UUID;
BEGIN
  SELECT COALESCE(NULLIF(timezone, ''), 'UTC'), COALESCE(daily_study_goal_minutes, 60)
    INTO v_tz, v_goal_minutes
  FROM public.profiles WHERE id = p_user_id;

  v_local_date := (p_ended_at AT TIME ZONE v_tz)::DATE;
  v_local_hour := EXTRACT(HOUR FROM (p_ended_at AT TIME ZONE v_tz))::INTEGER;
  v_duration_minutes := GREATEST(1, ROUND(GREATEST(0, p_duration_seconds)::NUMERIC / 60.0)::INTEGER);

  -- 1. Idempotent study session insert
  INSERT INTO public.study_sessions (
    user_id, module, activity_type, reference_id,
    started_at, ended_at, duration_seconds, local_activity_date, is_qualifying
  )
  VALUES (
    p_user_id, p_module, p_activity_type, p_reference_id,
    p_started_at, p_ended_at, GREATEST(0, p_duration_seconds), v_local_date, TRUE
  )
  ON CONFLICT (user_id, activity_type, reference_id) DO NOTHING
  RETURNING id INTO v_session_id;

  IF v_session_id IS NULL THEN
    RETURN; -- Already recorded
  END IF;

  -- 2. Upsert daily_activity
  INSERT INTO public.daily_activity (
    user_id, activity_date, total_study_minutes, total_sessions,
    completed_reading, completed_writing, completed_listening, completed_speaking
  )
  VALUES (
    p_user_id, v_local_date, v_duration_minutes, 1,
    CASE WHEN p_module = 'reading' THEN 1 ELSE 0 END,
    CASE WHEN p_module = 'writing' THEN 1 ELSE 0 END,
    CASE WHEN p_module = 'listening' THEN 1 ELSE 0 END,
    CASE WHEN p_module = 'speaking' THEN 1 ELSE 0 END
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE
    SET total_study_minutes = public.daily_activity.total_study_minutes + v_duration_minutes,
        total_sessions = public.daily_activity.total_sessions + 1,
        completed_reading = public.daily_activity.completed_reading + CASE WHEN p_module = 'reading' THEN 1 ELSE 0 END,
        completed_writing = public.daily_activity.completed_writing + CASE WHEN p_module = 'writing' THEN 1 ELSE 0 END,
        completed_listening = public.daily_activity.completed_listening + CASE WHEN p_module = 'listening' THEN 1 ELSE 0 END,
        completed_speaking = public.daily_activity.completed_speaking + CASE WHEN p_module = 'speaking' THEN 1 ELSE 0 END,
        updated_at = NOW()
  RETURNING total_study_minutes, total_sessions INTO v_daily_minutes, v_daily_sessions;

  -- 3. Update user_streaks
  SELECT * INTO v_streak FROM public.user_streaks WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.user_streaks (user_id, current_streak, longest_streak, last_activity_date, total_active_days)
    VALUES (p_user_id, 1, 1, v_local_date, 1);
    v_new_streak := 1;
    v_new_longest := 1;
    v_new_active_days := 1;
  ELSIF v_streak.last_activity_date = v_local_date THEN
    v_new_streak := v_streak.current_streak;
    v_new_longest := v_streak.longest_streak;
    v_new_active_days := v_streak.total_active_days;
  ELSIF v_streak.last_activity_date = (v_local_date - 1) THEN
    v_new_streak := v_streak.current_streak + 1;
    v_new_longest := GREATEST(v_streak.longest_streak, v_new_streak);
    v_new_active_days := v_streak.total_active_days + 1;

    UPDATE public.user_streaks
    SET current_streak = v_new_streak,
        longest_streak = v_new_longest,
        last_activity_date = v_local_date,
        total_active_days = v_new_active_days,
        updated_at = NOW()
    WHERE user_id = p_user_id;

    IF v_new_streak IN (3, 7, 14, 30, 60, 100) THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (
        p_user_id,
        format('%s-Day Study Streak!', v_new_streak),
        format('You have studied for %s consecutive days. Keep building momentum!', v_new_streak),
        'streak',
        '/dashboard/activity'
      );
    END IF;
  ELSE
    v_new_streak := 1;
    v_new_longest := GREATEST(v_streak.longest_streak, 1);
    v_new_active_days := v_streak.total_active_days + 1;

    UPDATE public.user_streaks
    SET current_streak = 1,
        longest_streak = v_new_longest,
        last_activity_date = v_local_date,
        total_active_days = v_new_active_days,
        updated_at = NOW()
    WHERE user_id = p_user_id;
  END IF;

  -- 4. Daily & streak XP bonuses
  IF v_daily_minutes >= 30 THEN
    PERFORM public.award_xp_internal(p_user_id, 'study_30_minutes', v_local_date::TEXT);
  END IF;

  IF v_daily_minutes >= v_goal_minutes THEN
    IF public.award_xp_internal(p_user_id, 'daily_goal_met', v_local_date::TEXT) > 0 THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (
        p_user_id,
        'Daily Study Goal Achieved!',
        format('Great work hitting your %s-minute study target today.', v_goal_minutes),
        'goal',
        '/dashboard'
      );
    END IF;
  END IF;

  IF v_new_streak >= 7 THEN
    PERFORM public.award_xp_internal(p_user_id, 'streak_7_days', format('streak_7_%s', v_local_date));
  END IF;

  IF v_new_streak >= 30 THEN
    PERFORM public.award_xp_internal(p_user_id, 'streak_30_days', format('streak_30_%s', v_local_date));
  END IF;

  -- 5. Evaluate achievements
  SELECT COUNT(*) INTO v_total_sessions FROM public.study_sessions WHERE user_id = p_user_id AND is_qualifying = TRUE;
  SELECT COUNT(*) INTO v_total_reading FROM public.reading_attempts WHERE user_id = p_user_id AND status = 'completed';
  SELECT COUNT(*) INTO v_total_writing FROM public.writing_submissions WHERE user_id = p_user_id AND status IN ('submitted', 'evaluated');

  FOR v_ach IN SELECT * FROM public.achievements LOOP
    IF (v_ach.achievement_type = 'sessions_count' AND v_total_sessions >= v_ach.requirement_value)
      OR (v_ach.achievement_type = 'reading_count' AND v_total_reading >= v_ach.requirement_value)
      OR (v_ach.achievement_type = 'writing_count' AND v_total_writing >= v_ach.requirement_value)
      OR (v_ach.achievement_type = 'streak_days' AND v_new_longest >= v_ach.requirement_value)
      OR (v_ach.achievement_type = 'night_study' AND (v_local_hour >= 22 OR v_local_hour < 4))
      OR (v_ach.achievement_type = 'perfect_reading' AND p_perfect_reading = TRUE)
    THEN
      INSERT INTO public.user_achievements (user_id, achievement_id)
      VALUES (p_user_id, v_ach.id)
      ON CONFLICT (user_id, achievement_id) DO NOTHING
      RETURNING id INTO v_unlocked_id;

      IF v_unlocked_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
        VALUES (
          p_user_id,
          format('Achievement Unlocked: %s', v_ach.name),
          v_ach.description,
          'achievement',
          '/dashboard/achievements'
        );

        IF v_ach.xp_reward > 0 THEN
          INSERT INTO public.reward_transactions (user_id, activity_reference, activity_type, xp_earned)
          VALUES (p_user_id, v_ach.slug, 'achievement_unlocked', v_ach.xp_reward)
          ON CONFLICT (user_id, activity_type, activity_reference) DO NOTHING;

          UPDATE public.user_rewards
          SET total_xp = total_xp + v_ach.xp_reward,
              current_level = public.calculate_level(total_xp + v_ach.xp_reward),
              updated_at = NOW()
          WHERE user_id = p_user_id;
        END IF;
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- Helper: Normalize answer string for fair IELTS comparison
CREATE OR REPLACE FUNCTION public.normalize_ielts_answer(p_val TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(lower(trim(COALESCE(p_val, ''))), '\s+', ' ', 'g');
$$;

-- RPC: Server-side scoring of an in-progress Reading attempt
CREATE OR REPLACE FUNCTION public.submit_reading_attempt(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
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
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.reading_attempts
  WHERE id = p_attempt_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reading attempt not found.';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RETURN jsonb_build_object(
      'attempt_id', v_attempt.id,
      'status', v_attempt.status,
      'raw_score', v_attempt.raw_score,
      'estimated_band', v_attempt.estimated_band
    );
  END IF;

  SELECT * INTO v_test FROM public.reading_tests WHERE id = v_attempt.test_id;

  FOR v_q IN
    SELECT rq.id, rak.correct_answer
    FROM public.reading_questions rq
    JOIN public.reading_passages rp ON rp.id = rq.passage_id
    LEFT JOIN public.reading_answer_keys rak ON rak.question_id = rq.id
    WHERE rp.test_id = v_attempt.test_id
    ORDER BY rp.passage_order, rq.question_order
  LOOP
    v_total_questions := v_total_questions + 1;
    IF v_q.correct_answer IS NOT NULL THEN
      v_has_answer_keys := TRUE;
    END IF;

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
    ELSIF v_q.correct_answer IS NULL THEN
      v_is_correct := NULL;
    ELSE
      v_accepted := v_q.correct_answer;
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

      IF v_is_correct THEN
        v_correct := v_correct + 1;
      ELSE
        v_incorrect := v_incorrect + 1;
      END IF;
    END IF;

    INSERT INTO public.reading_responses (attempt_id, question_id, user_answer, is_correct)
    VALUES (p_attempt_id, v_q.id, v_user_answer_json, v_is_correct)
    ON CONFLICT (attempt_id, question_id) DO UPDATE
      SET is_correct = EXCLUDED.is_correct,
          updated_at = NOW();
  END LOOP;

  -- Map raw score to estimated band using configurable conversion table (only if answer keys exist)
  IF v_has_answer_keys AND v_total_questions > 0 THEN
    SELECT mapping INTO v_mapping
    FROM public.band_conversion_tables
    WHERE id = v_test.conversion_table_id;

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

  v_duration_seconds := GREATEST(
    1,
    LEAST(
      COALESCE(v_test.duration_minutes, 60) * 60 + 60,
      EXTRACT(EPOCH FROM (v_now - v_attempt.started_at))::INTEGER
    )
  );

  UPDATE public.reading_attempts
  SET status = 'completed',
      submitted_at = v_now,
      duration_seconds = v_duration_seconds,
      correct_answers = v_correct,
      incorrect_answers = v_incorrect,
      unanswered = v_unanswered,
      raw_score = v_correct,
      estimated_band = v_band,
      updated_at = v_now
  WHERE id = p_attempt_id;

  -- Award XP & record qualifying activity/streak/achievements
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
    v_user_id,
    'reading',
    'reading_test',
    p_attempt_id::TEXT,
    v_attempt.started_at,
    v_now,
    v_duration_seconds,
    (v_has_answer_keys AND v_total_questions > 0 AND v_correct = v_total_questions)
  );

  RETURN jsonb_build_object(
    'attempt_id', p_attempt_id,
    'status', 'completed',
    'total_questions', v_total_questions,
    'correct_answers', v_correct,
    'incorrect_answers', v_incorrect,
    'unanswered', v_unanswered,
    'raw_score', v_correct,
    'estimated_band', v_band,
    'xp_earned', v_xp_earned
  );
END;
$$;

-- RPC: Return full post-submission review including private answer keys & explanations
CREATE OR REPLACE FUNCTION public.get_reading_attempt_review(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_attempt RECORD;
  v_questions JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_attempt FROM public.reading_attempts WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found.';
  END IF;

  IF v_attempt.user_id <> v_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized.';
  END IF;

  IF v_attempt.status = 'in_progress' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Cannot reveal answer keys before test submission.';
  END IF;

  SELECT COALESCE(jsonb_agg(item ORDER BY passage_order, question_order), '[]'::jsonb)
  INTO v_questions
  FROM (
    SELECT
      rp.passage_order,
      rq.question_order,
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
        'correct_answer', rak.correct_answer,
        'explanation', rak.explanation,
        'passage_reference', rak.passage_reference
      ) AS item
    FROM public.reading_questions rq
    JOIN public.reading_passages rp ON rp.id = rq.passage_id
    LEFT JOIN public.reading_responses rr ON rr.question_id = rq.id AND rr.attempt_id = p_attempt_id
    LEFT JOIN public.reading_answer_keys rak ON rak.question_id = rq.id
    WHERE rp.test_id = v_attempt.test_id
  ) sub;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'questions', v_questions
  );
END;
$$;
