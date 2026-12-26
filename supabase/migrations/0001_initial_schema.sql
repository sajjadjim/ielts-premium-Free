-- =============================================================================
-- BandPath IELTS Practice Platform - Initial Database Schema & RLS Policies
-- Migration: 0001_initial_schema.sql
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. PROFILES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  country TEXT,
  city TEXT,
  target_band NUMERIC(2,1) CHECK (target_band IS NULL OR (target_band >= 1.0 AND target_band <= 9.0)),
  current_band NUMERIC(2,1) CHECK (current_band IS NULL OR (current_band >= 1.0 AND current_band <= 9.0)),
  test_type TEXT NOT NULL DEFAULT 'academic' CHECK (test_type IN ('academic', 'general_training')),
  target_exam_date DATE,
  preferred_study_goal TEXT,
  bio TEXT,
  daily_study_goal_minutes INTEGER NOT NULL DEFAULT 60 CHECK (daily_study_goal_minutes >= 10 AND daily_study_goal_minutes <= 480),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 2. CONFIGURABLE BAND CONVERSION TABLES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.band_conversion_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module TEXT NOT NULL CHECK (module IN ('reading', 'listening')),
  test_type TEXT NOT NULL CHECK (test_type IN ('academic', 'general_training')),
  name TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  mapping JSONB NOT NULL, -- e.g. [{"min": 39, "max": 40, "band": 9.0}, ...]
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 3. IELTS READING MODULE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.reading_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  test_type TEXT NOT NULL DEFAULT 'academic' CHECK (test_type IN ('academic', 'general_training')),
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  conversion_table_id UUID REFERENCES public.band_conversion_tables(id) ON DELETE SET NULL,
  total_questions INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reading_passages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  content TEXT NOT NULL,
  passage_order INTEGER NOT NULL CHECK (passage_order >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (test_id, passage_order)
);

CREATE TABLE IF NOT EXISTS public.reading_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id UUID NOT NULL REFERENCES public.reading_passages(id) ON DELETE CASCADE,
  question_type TEXT NOT NULL CHECK (
    question_type IN (
      'multiple_choice',
      'true_false_not_given',
      'yes_no_not_given',
      'matching_headings',
      'matching_information',
      'matching_features',
      'matching_sentence_endings',
      'sentence_completion',
      'summary_completion',
      'note_completion',
      'table_completion',
      'flowchart_completion',
      'diagram_label_completion',
      'short_answer'
    )
  ),
  question_group_instructions TEXT,
  question_text TEXT NOT NULL,
  options JSONB, -- choices/headings/table metadata for rendering
  image_url TEXT,
  question_order INTEGER NOT NULL CHECK (question_order >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (passage_id, question_order)
);

-- Separate answer key table so students CANNOT read answers via REST API before submitting.
CREATE TABLE IF NOT EXISTS public.reading_answer_keys (
  question_id UUID PRIMARY KEY REFERENCES public.reading_questions(id) ON DELETE CASCADE,
  correct_answer JSONB NOT NULL, -- supports string or array of accepted answers
  explanation TEXT,
  passage_reference TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reading_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  test_id UUID NOT NULL REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  correct_answers INTEGER NOT NULL DEFAULT 0,
  incorrect_answers INTEGER NOT NULL DEFAULT 0,
  unanswered INTEGER NOT NULL DEFAULT 0,
  raw_score INTEGER NOT NULL DEFAULT 0,
  estimated_band NUMERIC(2,1),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'expired')),
  flagged_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reading_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.reading_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.reading_questions(id) ON DELETE CASCADE,
  user_answer JSONB,
  is_correct BOOLEAN,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, question_id)
);

-- =============================================================================
-- 4. IELTS WRITING MODULE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.writing_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('task_1', 'task_2')),
  test_type TEXT NOT NULL CHECK (test_type IN ('academic', 'general_training')),
  category TEXT NOT NULL, -- e.g. line_graph, bar_chart, formal_letter, opinion_essay
  prompt TEXT NOT NULL,
  instructions TEXT,
  image_url TEXT,
  minimum_words INTEGER NOT NULL DEFAULT 150,
  suggested_duration INTEGER NOT NULL DEFAULT 20, -- minutes
  difficulty TEXT NOT NULL DEFAULT 'intermediate' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.writing_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.writing_tasks(id) ON DELETE CASCADE,
  essay_content TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'evaluated')),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.writing_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL UNIQUE REFERENCES public.writing_submissions(id) ON DELETE CASCADE,
  evaluator_type TEXT NOT NULL DEFAULT 'manual' CHECK (evaluator_type IN ('manual', 'ai', 'self_review')),
  task_achievement_response NUMERIC(2,1) CHECK (task_achievement_response >= 0 AND task_achievement_response <= 9),
  coherence_cohesion NUMERIC(2,1) CHECK (coherence_cohesion >= 0 AND coherence_cohesion <= 9),
  lexical_resource NUMERIC(2,1) CHECK (lexical_resource >= 0 AND lexical_resource <= 9),
  grammatical_accuracy NUMERIC(2,1) CHECK (grammatical_accuracy >= 0 AND grammatical_accuracy <= 9),
  estimated_overall_band NUMERIC(2,1) CHECK (estimated_overall_band >= 0 AND estimated_overall_band <= 9),
  feedback JSONB NOT NULL DEFAULT '{}'::jsonb, -- strengths, weaknesses, grammar_corrections, vocabulary_suggestions, improved_sentences
  evaluated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 5. STUDY ACTIVITY & STREAK SYSTEM
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('reading', 'writing', 'listening', 'speaking')),
  activity_type TEXT NOT NULL, -- e.g. reading_test, writing_task, practice_session
  reference_id TEXT, -- idempotency key (e.g. attempt id or submission id)
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  local_activity_date DATE NOT NULL,
  is_qualifying BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, activity_type, reference_id)
);

CREATE TABLE IF NOT EXISTS public.daily_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  total_study_minutes INTEGER NOT NULL DEFAULT 0,
  total_sessions INTEGER NOT NULL DEFAULT 0,
  completed_reading INTEGER NOT NULL DEFAULT 0,
  completed_writing INTEGER NOT NULL DEFAULT 0,
  completed_listening INTEGER NOT NULL DEFAULT 0,
  completed_speaking INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, activity_date)
);

CREATE TABLE IF NOT EXISTS public.user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_activity_date DATE,
  total_active_days INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 6. REWARDS, XP & ACHIEVEMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.reward_config (
  action_key TEXT PRIMARY KEY,
  xp_amount INTEGER NOT NULL CHECK (xp_amount >= 0),
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reward_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_reference TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  xp_earned INTEGER NOT NULL CHECK (xp_earned > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, activity_type, activity_reference)
);

CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'trophy',
  achievement_type TEXT NOT NULL, -- sessions_count, reading_count, writing_count, streak_days, perfect_reading, night_study
  requirement_value INTEGER NOT NULL DEFAULT 1,
  xp_reward INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, achievement_id)
);

-- =============================================================================
-- 7. NOTIFICATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'info' CHECK (
    notification_type IN ('info', 'achievement', 'streak', 'goal', 'evaluation', 'xp')
  ),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 8. INDEXES
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_reading_passages_test_id ON public.reading_passages(test_id);
CREATE INDEX IF NOT EXISTS idx_reading_questions_passage_id ON public.reading_questions(passage_id);
CREATE INDEX IF NOT EXISTS idx_reading_attempts_user_id ON public.reading_attempts(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_reading_attempts_test_id ON public.reading_attempts(test_id);
CREATE INDEX IF NOT EXISTS idx_reading_responses_attempt_id ON public.reading_responses(attempt_id);
CREATE INDEX IF NOT EXISTS idx_writing_submissions_user_id ON public.writing_submissions(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_writing_submissions_task_id ON public.writing_submissions(task_id);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON public.study_sessions(user_id, local_activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activity_user_date ON public.daily_activity(user_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_reward_transactions_user_id ON public.reward_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- =============================================================================
-- 9. HELPER FUNCTIONS & TRIGGERS
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Prevent non-admin users from escalating their own role column
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change user roles.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();

-- Auto-create profile, streak, rewards, and welcome notification on first sign-in
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NEW.raw_user_meta_data ->> 'picture')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_streaks (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_rewards (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
  VALUES (
    NEW.id,
    'Welcome to BandPath!',
    'Your account is ready. Complete your first Reading or Writing practice session to start your study streak.',
    'info',
    '/dashboard/reading'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Attach updated_at triggers
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reading_tests_updated_at ON public.reading_tests;
CREATE TRIGGER trg_reading_tests_updated_at BEFORE UPDATE ON public.reading_tests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reading_attempts_updated_at ON public.reading_attempts;
CREATE TRIGGER trg_reading_attempts_updated_at BEFORE UPDATE ON public.reading_attempts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reading_responses_updated_at ON public.reading_responses;
CREATE TRIGGER trg_reading_responses_updated_at BEFORE UPDATE ON public.reading_responses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_writing_tasks_updated_at ON public.writing_tasks;
CREATE TRIGGER trg_writing_tasks_updated_at BEFORE UPDATE ON public.writing_tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_writing_submissions_updated_at ON public.writing_submissions;
CREATE TRIGGER trg_writing_submissions_updated_at BEFORE UPDATE ON public.writing_submissions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_daily_activity_updated_at ON public.daily_activity;
CREATE TRIGGER trg_daily_activity_updated_at BEFORE UPDATE ON public.daily_activity FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 10. ROW LEVEL SECURITY (RLS)
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.band_conversion_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.writing_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.writing_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.writing_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Users can view own profile or admin all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Band conversion tables (readable by authenticated users, managed by admins)
CREATE POLICY "Authenticated users read band conversion tables"
  ON public.band_conversion_tables FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins manage band conversion tables"
  ON public.band_conversion_tables FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Reading tests, passages, questions
CREATE POLICY "Users read published reading tests"
  ON public.reading_tests FOR SELECT
  USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage reading tests"
  ON public.reading_tests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Users read passages of published tests"
  ON public.reading_passages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_tests rt
      WHERE rt.id = test_id AND (rt.is_published = true OR public.is_admin())
    )
  );

CREATE POLICY "Admins manage reading passages"
  ON public.reading_passages FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Users read questions of published tests"
  ON public.reading_questions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_passages rp
      JOIN public.reading_tests rt ON rt.id = rp.test_id
      WHERE rp.id = passage_id AND (rt.is_published = true OR public.is_admin())
    )
  );

CREATE POLICY "Admins manage reading questions"
  ON public.reading_questions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Answer keys strictly restricted to admins (scoring & review happen via SECURITY DEFINER RPC)
CREATE POLICY "Only admins access answer keys directly"
  ON public.reading_answer_keys FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Reading attempts & responses (owned by user)
CREATE POLICY "Users read own reading attempts"
  ON public.reading_attempts FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users create own reading attempts"
  ON public.reading_attempts FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'in_progress');

CREATE POLICY "Users update own in-progress reading attempts"
  ON public.reading_attempts FOR UPDATE
  USING (auth.uid() = user_id AND status = 'in_progress')
  WITH CHECK (auth.uid() = user_id AND status = 'in_progress');

CREATE POLICY "Users read own reading responses"
  ON public.reading_responses FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_attempts ra
      WHERE ra.id = attempt_id AND (ra.user_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Users upsert own responses while attempt in progress"
  ON public.reading_responses FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reading_attempts ra
      WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'
    )
  );

CREATE POLICY "Users update own responses while attempt in progress"
  ON public.reading_responses FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_attempts ra
      WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reading_attempts ra
      WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'
    )
  );

-- Writing tasks, submissions, evaluations
CREATE POLICY "Users read published writing tasks"
  ON public.writing_tasks FOR SELECT
  USING (is_published = true OR public.is_admin());

CREATE POLICY "Admins manage writing tasks"
  ON public.writing_tasks FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Users read own writing submissions"
  ON public.writing_submissions FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users create own writing drafts"
  ON public.writing_submissions FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'draft');

CREATE POLICY "Users update own writing drafts"
  ON public.writing_submissions FOR UPDATE
  USING (auth.uid() = user_id AND status = 'draft')
  WITH CHECK (auth.uid() = user_id AND status = 'draft');

CREATE POLICY "Users delete own writing drafts"
  ON public.writing_submissions FOR DELETE
  USING (auth.uid() = user_id AND status = 'draft');

CREATE POLICY "Users read own writing evaluations"
  ON public.writing_evaluations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.writing_submissions ws
      WHERE ws.id = submission_id AND (ws.user_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Admins manage writing evaluations"
  ON public.writing_evaluations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Activity, streaks, rewards (read-only for owners; mutated exclusively via SECURITY DEFINER functions)
CREATE POLICY "Users read own study sessions"
  ON public.study_sessions FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users read own daily activity"
  ON public.daily_activity FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users read own streaks"
  ON public.user_streaks FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Authenticated users read reward config"
  ON public.reward_config FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins manage reward config"
  ON public.reward_config FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Users read own rewards"
  ON public.user_rewards FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users read own reward transactions"
  ON public.reward_transactions FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Authenticated users read achievements catalog"
  ON public.achievements FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins manage achievements catalog"
  ON public.achievements FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Users read own unlocked achievements"
  ON public.user_achievements FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- Notifications (owner can read and mark read)
CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- =============================================================================
-- 11. DEFAULT REFERENCE DATA (NON-USER CONFIG ONLY)
-- =============================================================================
INSERT INTO public.reward_config (action_key, xp_amount, description) VALUES
  ('reading_completed', 50, 'Complete an IELTS Reading test'),
  ('writing_completed', 50, 'Submit an IELTS Writing task'),
  ('study_30_minutes', 20, 'Study for 30+ minutes in a day'),
  ('daily_goal_met', 30, 'Reach your daily study goal'),
  ('streak_7_days', 100, 'Maintain a 7-day study streak'),
  ('streak_30_days', 300, 'Maintain a 30-day study streak')
ON CONFLICT (action_key) DO NOTHING;

INSERT INTO public.band_conversion_tables (module, test_type, name, is_default, mapping)
SELECT 'reading', 'academic', 'Standard Academic Reading Conversion (40 Questions)', true,
  '[
    {"min":39,"max":40,"band":9.0},
    {"min":37,"max":38,"band":8.5},
    {"min":35,"max":36,"band":8.0},
    {"min":33,"max":34,"band":7.5},
    {"min":30,"max":32,"band":7.0},
    {"min":27,"max":29,"band":6.5},
    {"min":23,"max":26,"band":6.0},
    {"min":19,"max":22,"band":5.5},
    {"min":15,"max":18,"band":5.0},
    {"min":13,"max":14,"band":4.5},
    {"min":10,"max":12,"band":4.0},
    {"min":8,"max":9,"band":3.5},
    {"min":6,"max":7,"band":3.0},
    {"min":4,"max":5,"band":2.5},
    {"min":1,"max":3,"band":2.0},
    {"min":0,"max":0,"band":0.0}
  ]'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM public.band_conversion_tables
  WHERE module = 'reading' AND test_type = 'academic' AND is_default = true
);

INSERT INTO public.achievements (slug, name, description, icon, achievement_type, requirement_value, xp_reward) VALUES
  ('first_step', 'First Step', 'Complete your first practice session.', 'footprints', 'sessions_count', 1, 25),
  ('reading_explorer', 'Reading Explorer', 'Complete 10 IELTS Reading tests.', 'book-open', 'reading_count', 10, 150),
  ('writing_master', 'Writing Master', 'Complete 10 IELTS Writing tasks.', 'pen-tool', 'writing_count', 10, 150),
  ('consistency_champion', 'Consistency Champion', 'Maintain a 7-day study streak.', 'flame', 'streak_days', 7, 100),
  ('dedicated_learner', 'Dedicated Learner', 'Maintain a 30-day study streak.', 'award', 'streak_days', 30, 300),
  ('knowledge_seeker', 'Knowledge Seeker', 'Complete 50 practice sessions.', 'sparkles', 'sessions_count', 50, 250),
  ('night_owl', 'Night Owl', 'Complete a study session between 10 PM and 4 AM.', 'moon', 'night_study', 1, 40),
  ('perfect_score', 'Perfect Score', 'Achieve full marks on a reading test.', 'trophy', 'perfect_reading', 1, 200)
ON CONFLICT (slug) DO NOTHING;

-- =============================================================================
-- 12. STORAGE BUCKET POLICIES (Run after creating buckets in Supabase Dashboard)
-- =============================================================================
-- Create two buckets in Supabase Storage:
--   1. "avatars" (public)
--   2. "writing-assets" (public)
-- Example RLS policies (uncomment once buckets exist):
--
-- CREATE POLICY "Users upload own avatar" ON storage.objects
--   FOR INSERT TO authenticated
--   WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
--
-- CREATE POLICY "Users update own avatar" ON storage.objects
--   FOR UPDATE TO authenticated
--   USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
--
-- CREATE POLICY "Admins manage writing assets" ON storage.objects
--   FOR ALL TO authenticated
--   USING (bucket_id = 'writing-assets' AND public.is_admin())
--   WITH CHECK (bucket_id = 'writing-assets' AND public.is_admin());
