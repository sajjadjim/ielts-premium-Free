-- =============================================================================
-- BandPath IELTS Practice Platform - Firebase Third-Party Auth Compatibility
-- Migration: 0004_firebase_auth_migration.sql
-- =============================================================================
-- PURPOSE:
-- Firebase UIDs are alphanumeric TEXT strings (not UUIDs).
-- This migration switches user ID columns to TEXT, replaces auth.uid() with
-- public.current_user_id() (reading auth.jwt() ->> 'sub'), updates RLS policies
-- & RPCs, and adds ensure_firebase_user_profile() for first-login setup.
--
-- PREREQUISITE in Supabase Dashboard:
--   Authentication -> Third-Party Auth -> Add Provider -> Firebase
--   Project ID: ielts-premium
-- =============================================================================

-- 1. Central helper: reads Firebase UID from JWT sub claim as TEXT
CREATE OR REPLACE FUNCTION public.current_user_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() ->> 'sub', ''),
    auth.uid()::TEXT
  );
$$;

-- 2. Drop existing RLS policies that reference auth.uid() or UUID user ID columns
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- 3. Drop old foreign keys referencing auth.users(id) and public.profiles(id)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.reading_tests DROP CONSTRAINT IF EXISTS reading_tests_created_by_fkey;
ALTER TABLE public.reading_attempts DROP CONSTRAINT IF EXISTS reading_attempts_user_id_fkey;
ALTER TABLE public.writing_tasks DROP CONSTRAINT IF EXISTS writing_tasks_created_by_fkey;
ALTER TABLE public.writing_submissions DROP CONSTRAINT IF EXISTS writing_submissions_user_id_fkey;
ALTER TABLE public.writing_evaluations DROP CONSTRAINT IF EXISTS writing_evaluations_evaluated_by_fkey;
ALTER TABLE public.study_sessions DROP CONSTRAINT IF EXISTS study_sessions_user_id_fkey;
ALTER TABLE public.daily_activity DROP CONSTRAINT IF EXISTS daily_activity_user_id_fkey;
ALTER TABLE public.user_streaks DROP CONSTRAINT IF EXISTS user_streaks_user_id_fkey;
ALTER TABLE public.user_rewards DROP CONSTRAINT IF EXISTS user_rewards_user_id_fkey;
ALTER TABLE public.reward_transactions DROP CONSTRAINT IF EXISTS reward_transactions_user_id_fkey;
ALTER TABLE public.user_achievements DROP CONSTRAINT IF EXISTS user_achievements_user_id_fkey;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
ALTER TABLE public.resource_library DROP CONSTRAINT IF EXISTS resource_library_uploaded_by_fkey;
ALTER TABLE public.resource_reading_progress DROP CONSTRAINT IF EXISTS resource_reading_progress_user_id_fkey;

-- Remove old Supabase auth.users trigger (Firebase handles user creation now)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 4. Convert user ID columns from UUID to TEXT
ALTER TABLE public.profiles ALTER COLUMN id TYPE TEXT USING id::TEXT;
ALTER TABLE public.reading_tests ALTER COLUMN created_by TYPE TEXT USING created_by::TEXT;
ALTER TABLE public.reading_attempts ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.writing_tasks ALTER COLUMN created_by TYPE TEXT USING created_by::TEXT;
ALTER TABLE public.writing_submissions ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.writing_evaluations ALTER COLUMN evaluated_by TYPE TEXT USING evaluated_by::TEXT;
ALTER TABLE public.study_sessions ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.daily_activity ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.user_streaks ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.user_rewards ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.reward_transactions ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.user_achievements ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.notifications ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;
ALTER TABLE public.resource_library ALTER COLUMN uploaded_by TYPE TEXT USING uploaded_by::TEXT;
ALTER TABLE public.resource_reading_progress ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT;

-- 5. Re-add foreign keys pointing to public.profiles(id) (TEXT)
ALTER TABLE public.reading_tests ADD CONSTRAINT reading_tests_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.reading_attempts ADD CONSTRAINT reading_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.writing_tasks ADD CONSTRAINT writing_tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.writing_submissions ADD CONSTRAINT writing_submissions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.writing_evaluations ADD CONSTRAINT writing_evaluations_evaluated_by_fkey FOREIGN KEY (evaluated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.study_sessions ADD CONSTRAINT study_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.daily_activity ADD CONSTRAINT daily_activity_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_streaks ADD CONSTRAINT user_streaks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_rewards ADD CONSTRAINT user_rewards_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.reward_transactions ADD CONSTRAINT reward_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_achievements ADD CONSTRAINT user_achievements_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.resource_library ADD CONSTRAINT resource_library_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.resource_reading_progress ADD CONSTRAINT resource_reading_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- 6. Update is_admin() to use current_user_id()
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = public.current_user_id() AND role = 'admin'
  );
$$;

-- 7. First-login bootstrap RPC for Firebase-authenticated users
CREATE OR REPLACE FUNCTION public.ensure_firebase_user_profile(
  p_user_id TEXT,
  p_full_name TEXT DEFAULT NULL,
  p_email TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller TEXT := public.current_user_id();
BEGIN
  -- Ensure callers can only bootstrap their own profile (service_role bypasses when v_caller IS NULL)
  IF v_caller IS NOT NULL AND v_caller <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized profile initialization.';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, avatar_url)
  VALUES (
    p_user_id,
    COALESCE(NULLIF(p_full_name, ''), split_part(COALESCE(p_email, 'Student'), '@', 1)),
    p_email,
    p_avatar_url
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_streaks (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_rewards (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = p_user_id) THEN
    INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
    VALUES (
      p_user_id,
      'Welcome to BandPath!',
      'Your account is ready. Complete your first Reading or Writing practice session to start your study streak.',
      'info',
      '/dashboard/reading'
    );
  END IF;
END;
$$;

-- 8. Update internal & public RPC signatures from UUID user_id to TEXT
DROP FUNCTION IF EXISTS public.award_xp_internal(UUID, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.award_xp_internal(
  p_user_id TEXT,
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
BEGIN
  SELECT xp_amount INTO v_xp FROM public.reward_config WHERE action_key = p_action_key;
  IF v_xp IS NULL OR v_xp <= 0 THEN RETURN 0; END IF;

  INSERT INTO public.reward_transactions (user_id, activity_reference, activity_type, xp_earned)
  VALUES (p_user_id, p_reference_id, p_action_key, v_xp)
  ON CONFLICT (user_id, activity_type, activity_reference) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN RETURN 0; END IF;

  INSERT INTO public.user_rewards (user_id, total_xp, current_level)
  VALUES (p_user_id, v_xp, public.calculate_level(v_xp))
  ON CONFLICT (user_id) DO UPDATE
    SET total_xp = public.user_rewards.total_xp + v_xp,
        current_level = public.calculate_level(public.user_rewards.total_xp + v_xp),
        updated_at = NOW();

  RETURN v_xp;
END;
$$;

DROP FUNCTION IF EXISTS public.record_qualifying_activity_internal(UUID, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, BOOLEAN);
CREATE OR REPLACE FUNCTION public.record_qualifying_activity_internal(
  p_user_id TEXT,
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

  v_local_date := (p_ended_at AT TIME ZONE COALESCE(v_tz, 'UTC'))::DATE;
  v_local_hour := EXTRACT(HOUR FROM (p_ended_at AT TIME ZONE COALESCE(v_tz, 'UTC')))::INTEGER;
  v_duration_minutes := GREATEST(1, ROUND(GREATEST(0, p_duration_seconds)::NUMERIC / 60.0)::INTEGER);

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

  IF v_session_id IS NULL THEN RETURN; END IF;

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
  RETURNING total_study_minutes INTO v_daily_minutes;

  SELECT * INTO v_streak FROM public.user_streaks WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.user_streaks (user_id, current_streak, longest_streak, last_activity_date, total_active_days)
    VALUES (p_user_id, 1, 1, v_local_date, 1);
    v_new_streak := 1; v_new_longest := 1; v_new_active_days := 1;
  ELSIF v_streak.last_activity_date = v_local_date THEN
    v_new_streak := v_streak.current_streak; v_new_longest := v_streak.longest_streak;
  ELSIF v_streak.last_activity_date = (v_local_date - 1) THEN
    v_new_streak := v_streak.current_streak + 1;
    v_new_longest := GREATEST(v_streak.longest_streak, v_new_streak);
    v_new_active_days := v_streak.total_active_days + 1;
    UPDATE public.user_streaks
    SET current_streak = v_new_streak, longest_streak = v_new_longest,
        last_activity_date = v_local_date, total_active_days = v_new_active_days, updated_at = NOW()
    WHERE user_id = p_user_id;
    IF v_new_streak IN (3, 7, 14, 30, 60, 100) THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (p_user_id, format('%s-Day Study Streak!', v_new_streak),
        format('You have studied for %s consecutive days. Keep building momentum!', v_new_streak),
        'streak', '/dashboard/activity');
    END IF;
  ELSE
    v_new_streak := 1;
    v_new_longest := GREATEST(v_streak.longest_streak, 1);
    v_new_active_days := v_streak.total_active_days + 1;
    UPDATE public.user_streaks
    SET current_streak = 1, longest_streak = v_new_longest,
        last_activity_date = v_local_date, total_active_days = v_new_active_days, updated_at = NOW()
    WHERE user_id = p_user_id;
  END IF;

  IF v_daily_minutes >= 30 THEN
    PERFORM public.award_xp_internal(p_user_id, 'study_30_minutes', v_local_date::TEXT);
  END IF;
  IF v_daily_minutes >= COALESCE(v_goal_minutes, 60) THEN
    IF public.award_xp_internal(p_user_id, 'daily_goal_met', v_local_date::TEXT) > 0 THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (p_user_id, 'Daily Study Goal Achieved!',
        format('Great work hitting your %s-minute study target today.', COALESCE(v_goal_minutes, 60)),
        'goal', '/dashboard');
    END IF;
  END IF;
  IF v_new_streak >= 7 THEN
    PERFORM public.award_xp_internal(p_user_id, 'streak_7_days', format('streak_7_%s', v_local_date));
  END IF;
  IF v_new_streak >= 30 THEN
    PERFORM public.award_xp_internal(p_user_id, 'streak_30_days', format('streak_30_%s', v_local_date));
  END IF;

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
        VALUES (p_user_id, format('Achievement Unlocked: %s', v_ach.name), v_ach.description, 'achievement', '/dashboard/achievements');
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
    RETURN jsonb_build_object('attempt_id', v_attempt.id, 'status', v_attempt.status, 'raw_score', v_attempt.raw_score, 'estimated_band', v_attempt.estimated_band);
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
    IF v_q.correct_answer IS NOT NULL THEN v_has_answer_keys := TRUE; END IF;

    SELECT user_answer INTO v_user_answer_json FROM public.reading_responses WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
    v_user_text := CASE
      WHEN v_user_answer_json IS NULL THEN ''
      WHEN jsonb_typeof(v_user_answer_json) = 'string' THEN v_user_answer_json #>> '{}'
      ELSE COALESCE(v_user_answer_json::TEXT, '')
    END;
    v_has_answer := length(trim(v_user_text)) > 0;

    IF NOT v_has_answer THEN
      v_unanswered := v_unanswered + 1; v_is_correct := FALSE;
    ELSIF v_q.correct_answer IS NULL THEN
      v_is_correct := NULL;
    ELSE
      v_accepted := v_q.correct_answer; v_is_correct := FALSE;
      IF jsonb_typeof(v_accepted) = 'string' THEN
        v_is_correct := public.normalize_ielts_answer(v_user_text) = public.normalize_ielts_answer(v_accepted #>> '{}');
      ELSIF jsonb_typeof(v_accepted) = 'array' THEN
        FOR v_candidate IN SELECT jsonb_array_elements_text(v_accepted) LOOP
          IF public.normalize_ielts_answer(v_user_text) = public.normalize_ielts_answer(v_candidate) THEN
            v_is_correct := TRUE; EXIT;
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
      SELECT mapping INTO v_mapping FROM public.band_conversion_tables WHERE module = 'reading' AND test_type = v_test.test_type AND is_default = TRUE LIMIT 1;
    END IF;
    IF v_mapping IS NOT NULL THEN
      FOR v_entry IN SELECT jsonb_array_elements(v_mapping) LOOP
        IF v_correct >= (v_entry ->> 'min')::INTEGER AND v_correct <= (v_entry ->> 'max')::INTEGER THEN
          v_band := (v_entry ->> 'band')::NUMERIC(2,1); EXIT;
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
    VALUES (v_user_id, format('Reading Test Completed (+%s XP)', v_xp_earned),
      format('You finished "%s". Review your answers and explanations anytime.', COALESCE(v_test.title, 'Reading Test')),
      'xp', format('/dashboard/reading/results/%s', p_attempt_id));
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
        'question_id', rq.id, 'passage_id', rp.id, 'passage_title', rp.title,
        'passage_order', rp.passage_order, 'question_order', rq.question_order,
        'question_type', rq.question_type, 'question_text', rq.question_text,
        'options', rq.options, 'user_answer', rr.user_answer, 'is_correct', rr.is_correct,
        'correct_answer', rak.correct_answer, 'explanation', rak.explanation,
        'passage_reference', rak.passage_reference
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

-- 9. Re-create RLS Policies using public.current_user_id() (auth.jwt() ->> 'sub')
CREATE POLICY "Users can view own profile or admin all" ON public.profiles FOR SELECT USING (id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (id = public.current_user_id()) WITH CHECK (id = public.current_user_id());

CREATE POLICY "Authenticated users read band conversion tables" ON public.band_conversion_tables FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage band conversion tables" ON public.band_conversion_tables FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read published reading tests" ON public.reading_tests FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage reading tests" ON public.reading_tests FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read passages of published tests" ON public.reading_passages FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.reading_tests rt WHERE rt.id = test_id AND (rt.is_published = true OR public.is_admin())));
CREATE POLICY "Admins manage reading passages" ON public.reading_passages FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read questions of published tests" ON public.reading_questions FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.reading_passages rp JOIN public.reading_tests rt ON rt.id = rp.test_id WHERE rp.id = passage_id AND (rt.is_published = true OR public.is_admin())));
CREATE POLICY "Admins manage reading questions" ON public.reading_questions FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Only admins access answer keys directly" ON public.reading_answer_keys FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own reading attempts" ON public.reading_attempts FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users create own reading attempts" ON public.reading_attempts FOR INSERT WITH CHECK (user_id = public.current_user_id() AND status = 'in_progress');
CREATE POLICY "Users update own in-progress reading attempts" ON public.reading_attempts FOR UPDATE USING (user_id = public.current_user_id() AND status = 'in_progress') WITH CHECK (user_id = public.current_user_id() AND status = 'in_progress');

CREATE POLICY "Users read own reading responses" ON public.reading_responses FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND (ra.user_id = public.current_user_id() OR public.is_admin())));
CREATE POLICY "Users upsert own responses while attempt in progress" ON public.reading_responses FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = public.current_user_id() AND ra.status = 'in_progress'));
CREATE POLICY "Users update own responses while attempt in progress" ON public.reading_responses FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = public.current_user_id() AND ra.status = 'in_progress'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = public.current_user_id() AND ra.status = 'in_progress'));

CREATE POLICY "Users read published writing tasks" ON public.writing_tasks FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage writing tasks" ON public.writing_tasks FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own writing submissions" ON public.writing_submissions FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users create own writing drafts" ON public.writing_submissions FOR INSERT WITH CHECK (user_id = public.current_user_id() AND status = 'draft');
CREATE POLICY "Users update own writing drafts" ON public.writing_submissions FOR UPDATE USING (user_id = public.current_user_id() AND status = 'draft') WITH CHECK (user_id = public.current_user_id() AND status = 'draft');
CREATE POLICY "Users delete own writing drafts" ON public.writing_submissions FOR DELETE USING (user_id = public.current_user_id() AND status = 'draft');

CREATE POLICY "Users read own writing evaluations" ON public.writing_evaluations FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.writing_submissions ws WHERE ws.id = submission_id AND (ws.user_id = public.current_user_id() OR public.is_admin())));
CREATE POLICY "Admins manage writing evaluations" ON public.writing_evaluations FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own study sessions" ON public.study_sessions FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users read own daily activity" ON public.daily_activity FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users read own streaks" ON public.user_streaks FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());

CREATE POLICY "Authenticated users read reward config" ON public.reward_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage reward config" ON public.reward_config FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own rewards" ON public.user_rewards FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users read own reward transactions" ON public.reward_transactions FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());

CREATE POLICY "Authenticated users read achievements catalog" ON public.achievements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage achievements catalog" ON public.achievements FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Users read own unlocked achievements" ON public.user_achievements FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());

CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT USING (user_id = public.current_user_id());
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE USING (user_id = public.current_user_id()) WITH CHECK (user_id = public.current_user_id());

CREATE POLICY "Authenticated users read resource categories" ON public.resource_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage resource categories" ON public.resource_categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read published resources" ON public.resource_library FOR SELECT TO authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage resources" ON public.resource_library FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own resource progress" ON public.resource_reading_progress FOR SELECT USING (user_id = public.current_user_id() OR public.is_admin());
CREATE POLICY "Users insert own resource progress" ON public.resource_reading_progress FOR INSERT
  WITH CHECK (user_id = public.current_user_id() AND EXISTS (SELECT 1 FROM public.resource_library rl WHERE rl.id = resource_id AND rl.is_published = true));
CREATE POLICY "Users update own resource progress" ON public.resource_reading_progress FOR UPDATE USING (user_id = public.current_user_id()) WITH CHECK (user_id = public.current_user_id());
