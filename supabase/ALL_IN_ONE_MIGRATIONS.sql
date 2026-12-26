-- =============================================================================
-- BandPath IELTS Practice Platform - Initial Database Schema & RLS Policies
-- Migration: 0001_initial_schema.sql
-- =============================================================================
-- IMPORTANT: Zero IELTS practice content is seeded here. Only schema, security
-- policies, triggers, and non-content configuration (XP amounts, badge rules,
-- default conversion table).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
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

-- 2. CONFIGURABLE BAND CONVERSION TABLES
CREATE TABLE IF NOT EXISTS public.band_conversion_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module TEXT NOT NULL CHECK (module IN ('reading', 'listening')),
  test_type TEXT NOT NULL CHECK (test_type IN ('academic', 'general_training')),
  name TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  mapping JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. IELTS READING MODULE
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
  options JSONB,
  image_url TEXT,
  question_order INTEGER NOT NULL CHECK (question_order >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (passage_id, question_order)
);

-- Separate table keeps answer keys strictly hidden from students before submission.
CREATE TABLE IF NOT EXISTS public.reading_answer_keys (
  question_id UUID PRIMARY KEY REFERENCES public.reading_questions(id) ON DELETE CASCADE,
  correct_answer JSONB NOT NULL,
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

-- 4. IELTS WRITING MODULE
CREATE TABLE IF NOT EXISTS public.writing_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('task_1', 'task_2')),
  test_type TEXT NOT NULL CHECK (test_type IN ('academic', 'general_training')),
  category TEXT NOT NULL,
  prompt TEXT NOT NULL,
  instructions TEXT,
  image_url TEXT,
  minimum_words INTEGER NOT NULL DEFAULT 150,
  suggested_duration INTEGER NOT NULL DEFAULT 20,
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
  feedback JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. STUDY ACTIVITY & STREAK SYSTEM
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('reading', 'writing', 'listening', 'speaking')),
  activity_type TEXT NOT NULL,
  reference_id TEXT,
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

-- 6. REWARDS, XP & ACHIEVEMENTS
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
  achievement_type TEXT NOT NULL,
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

-- 7. NOTIFICATIONS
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

-- 8. INDEXES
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

-- 9. HELPER FUNCTIONS & TRIGGERS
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

  INSERT INTO public.user_streaks (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_rewards (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;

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

-- 10. ROW LEVEL SECURITY (RLS)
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

CREATE POLICY "Users can view own profile or admin all" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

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

CREATE POLICY "Users read own reading attempts" ON public.reading_attempts FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users create own reading attempts" ON public.reading_attempts FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'in_progress');
CREATE POLICY "Users update own in-progress reading attempts" ON public.reading_attempts FOR UPDATE USING (auth.uid() = user_id AND status = 'in_progress') WITH CHECK (auth.uid() = user_id AND status = 'in_progress');

CREATE POLICY "Users read own reading responses" ON public.reading_responses FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND (ra.user_id = auth.uid() OR public.is_admin())));
CREATE POLICY "Users upsert own responses while attempt in progress" ON public.reading_responses FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'));
CREATE POLICY "Users update own responses while attempt in progress" ON public.reading_responses FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.reading_attempts ra WHERE ra.id = attempt_id AND ra.user_id = auth.uid() AND ra.status = 'in_progress'));

CREATE POLICY "Users read published writing tasks" ON public.writing_tasks FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage writing tasks" ON public.writing_tasks FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own writing submissions" ON public.writing_submissions FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users create own writing drafts" ON public.writing_submissions FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'draft');
CREATE POLICY "Users update own writing drafts" ON public.writing_submissions FOR UPDATE USING (auth.uid() = user_id AND status = 'draft') WITH CHECK (auth.uid() = user_id AND status = 'draft');
CREATE POLICY "Users delete own writing drafts" ON public.writing_submissions FOR DELETE USING (auth.uid() = user_id AND status = 'draft');

CREATE POLICY "Users read own writing evaluations" ON public.writing_evaluations FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.writing_submissions ws WHERE ws.id = submission_id AND (ws.user_id = auth.uid() OR public.is_admin())));
CREATE POLICY "Admins manage writing evaluations" ON public.writing_evaluations FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own study sessions" ON public.study_sessions FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users read own daily activity" ON public.daily_activity FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users read own streaks" ON public.user_streaks FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Authenticated users read reward config" ON public.reward_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage reward config" ON public.reward_config FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own rewards" ON public.user_rewards FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users read own reward transactions" ON public.reward_transactions FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Authenticated users read achievements catalog" ON public.achievements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage achievements catalog" ON public.achievements FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Users read own unlocked achievements" ON public.user_achievements FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 11. DEFAULT REFERENCE CONFIG (ZERO IELTS CONTENT)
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
  '[{"min":39,"max":40,"band":9.0},{"min":37,"max":38,"band":8.5},{"min":35,"max":36,"band":8.0},{"min":33,"max":34,"band":7.5},{"min":30,"max":32,"band":7.0},{"min":27,"max":29,"band":6.5},{"min":23,"max":26,"band":6.0},{"min":19,"max":22,"band":5.5},{"min":15,"max":18,"band":5.0},{"min":13,"max":14,"band":4.5},{"min":10,"max":12,"band":4.0},{"min":8,"max":9,"band":3.5},{"min":6,"max":7,"band":3.0},{"min":4,"max":5,"band":2.5},{"min":1,"max":3,"band":2.0},{"min":0,"max":0,"band":0.0}]'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM public.band_conversion_tables WHERE module = 'reading' AND test_type = 'academic' AND is_default = true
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
-- BandPath IELTS Practice Platform - Admin CMS & PDF Resource Library
-- Migration: 0002_cms_and_resource_library.sql
-- =============================================================================

ALTER TABLE public.reading_passages
  ADD COLUMN IF NOT EXISTS content_format TEXT NOT NULL DEFAULT 'html'
    CHECK (content_format IN ('plain', 'html')),
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.writing_tasks
  ADD COLUMN IF NOT EXISTS image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reference_materials TEXT;

CREATE TABLE IF NOT EXISTS public.resource_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.resource_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  category_id UUID REFERENCES public.resource_categories(id) ON DELETE SET NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  thumbnail_url TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}'::text[],
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  is_recommended BOOLEAN NOT NULL DEFAULT FALSE,
  allow_download BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.resource_reading_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES public.resource_library(id) ON DELETE CASCADE,
  first_opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_viewed_page INTEGER NOT NULL DEFAULT 1 CHECK (last_viewed_page >= 1),
  total_pages INTEGER,
  total_viewing_seconds INTEGER NOT NULL DEFAULT 0 CHECK (total_viewing_seconds >= 0),
  UNIQUE (user_id, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_resource_library_category ON public.resource_library(category_id);
CREATE INDEX IF NOT EXISTS idx_resource_library_published ON public.resource_library(is_published, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_resource_library_tags ON public.resource_library USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_resource_progress_user ON public.resource_reading_progress(user_id, last_opened_at DESC);

DROP TRIGGER IF EXISTS trg_resource_categories_updated_at ON public.resource_categories;
CREATE TRIGGER trg_resource_categories_updated_at BEFORE UPDATE ON public.resource_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_resource_library_updated_at ON public.resource_library;
CREATE TRIGGER trg_resource_library_updated_at BEFORE UPDATE ON public.resource_library FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.resource_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_reading_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read resource categories" ON public.resource_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage resource categories" ON public.resource_categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read published resources" ON public.resource_library FOR SELECT TO authenticated USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage resources" ON public.resource_library FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own resource progress" ON public.resource_reading_progress FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users insert own resource progress" ON public.resource_reading_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.resource_library rl WHERE rl.id = resource_id AND rl.is_published = true));
CREATE POLICY "Users update own resource progress" ON public.resource_reading_progress FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Default empty category labels (no PDFs or IELTS content seeded)
INSERT INTO public.resource_categories (name, slug, sort_order) VALUES
  ('Reading', 'reading', 1),
  ('Writing', 'writing', 2),
  ('Listening', 'listening', 3),
  ('Speaking', 'speaking', 4),
  ('Grammar', 'grammar', 5),
  ('Vocabulary', 'vocabulary', 6),
  ('IELTS Preparation', 'ielts-preparation', 7),
  ('General English', 'general-english', 8),
  ('Study Materials', 'study-materials', 9)
ON CONFLICT (slug) DO NOTHING;

-- Storage buckets to create in Supabase Dashboard -> Storage:
--   PRIVATE: ielts-resources (Public: OFF — delivered via signed URLs)
--   PUBLIC:  avatars, writing-assets, reading-assets, resource-thumbnails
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
-- =============================================================================
-- BandPath IELTS Practice Platform - Reading Auto-Import System & Admin Allowlist
-- Migration: 0005_reading_auto_import_schema.sql
-- =============================================================================
-- Authorized Administrator Email: sajjadjim15@gmail.com
-- IMPORTANT: Zero IELTS practice content is invented or seeded here.
-- Run after 0001_initial_schema.sql, 0002, 0003, and 0004_firebase_auth_migration.sql.
-- =============================================================================

-- 1. Update is_admin() to verify BOTH profiles.role = 'admin' AND/OR allowlisted JWT email
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT (
    lower(COALESCE(auth.jwt() ->> 'email', '')) = 'sajjadjim15@gmail.com'
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = public.current_user_id()
        AND (role = 'admin' OR lower(COALESCE(email, '')) = 'sajjadjim15@gmail.com')
    )
  );
$$;

-- 2. Auto-assign role='admin' on first login ONLY for the verified allowlisted email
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
  v_jwt_email TEXT := lower(COALESCE(auth.jwt() ->> 'email', ''));
  v_verified_email TEXT := COALESCE(NULLIF(v_jwt_email, ''), lower(COALESCE(p_email, '')));
  v_role TEXT := CASE WHEN v_verified_email = 'sajjadjim15@gmail.com' THEN 'admin' ELSE 'student' END;
BEGIN
  IF v_caller IS NOT NULL AND v_caller <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized profile initialization.';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, avatar_url, role)
  VALUES (
    p_user_id,
    COALESCE(NULLIF(p_full_name, ''), split_part(COALESCE(v_verified_email, 'Student'), '@', 1)),
    NULLIF(v_verified_email, ''),
    p_avatar_url,
    v_role
  )
  ON CONFLICT (id) DO UPDATE
    SET role = CASE
      WHEN lower(COALESCE(auth.jwt() ->> 'email', '')) = 'sajjadjim15@gmail.com' THEN 'admin'
      ELSE public.profiles.role
    END,
    updated_at = NOW();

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

-- 3. Extend reading_tests with import/publish metadata
ALTER TABLE public.reading_tests
  ADD COLUMN IF NOT EXISTS total_passages INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  ADD COLUMN IF NOT EXISTS answer_key_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS practice_only BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.reading_tests
SET status = CASE WHEN is_published THEN 'published' ELSE 'draft' END
WHERE status IS NULL OR (is_published = TRUE AND status = 'draft');

-- 4. Extend reading_passages with passage_number (synced with passage_order)
ALTER TABLE public.reading_passages
  ADD COLUMN IF NOT EXISTS passage_number INTEGER;

UPDATE public.reading_passages
SET passage_number = passage_order
WHERE passage_number IS NULL;

-- 5. Structured paragraphs table (preserves A, B, C... labels & order)
CREATE TABLE IF NOT EXISTS public.reading_paragraphs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id UUID NOT NULL REFERENCES public.reading_passages(id) ON DELETE CASCADE,
  paragraph_label TEXT,
  paragraph_order INTEGER NOT NULL CHECK (paragraph_order >= 1),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (passage_id, paragraph_order)
);

-- 6. Structured question groups (shared instructions, options, word limit, required_answers)
CREATE TABLE IF NOT EXISTS public.reading_question_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  passage_id UUID NOT NULL REFERENCES public.reading_passages(id) ON DELETE CASCADE,
  group_start INTEGER NOT NULL CHECK (group_start >= 1),
  group_end INTEGER NOT NULL CHECK (group_end >= group_start),
  question_type TEXT NOT NULL,
  instructions TEXT,
  answer_limit TEXT,
  required_answers INTEGER NOT NULL DEFAULT 1 CHECK (required_answers >= 1),
  shared_options JSONB,
  group_order INTEGER NOT NULL CHECK (group_order >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Extend reading_questions to link to group_id & question_number
ALTER TABLE public.reading_questions
  DROP CONSTRAINT IF EXISTS reading_questions_question_type_check;

ALTER TABLE public.reading_questions
  ADD CONSTRAINT reading_questions_question_type_check CHECK (
    question_type IN (
      'multiple_choice',
      'multiple_choice_single',
      'multiple_choice_multiple',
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
      'diagram_labelling',
      'short_answer'
    )
  );

ALTER TABLE public.reading_questions
  ADD COLUMN IF NOT EXISTS test_id UUID REFERENCES public.reading_tests(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.reading_question_groups(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS question_number INTEGER;

-- Backfill question_number and test_id on existing rows
UPDATE public.reading_questions rq
SET question_number = rq.question_order,
    test_id = rp.test_id
FROM public.reading_passages rp
WHERE rp.id = rq.passage_id AND (rq.question_number IS NULL OR rq.test_id IS NULL);

-- Unique question number within each test (partial so legacy nulls never fail)
CREATE UNIQUE INDEX IF NOT EXISTS idx_reading_questions_test_number_unique
  ON public.reading_questions (test_id, question_number)
  WHERE test_id IS NOT NULL AND question_number IS NOT NULL;

-- 8. Reading Import Jobs (stores original pasted source text, parsed JSON & validation report)
CREATE TABLE IF NOT EXISTS public.reading_import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  test_id UUID REFERENCES public.reading_tests(id) ON DELETE SET NULL,
  test_title TEXT NOT NULL,
  original_text TEXT NOT NULL,
  parsed_data JSONB NOT NULL,
  validation_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  import_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (import_status IN ('parsed', 'draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Indexes
CREATE INDEX IF NOT EXISTS idx_reading_paragraphs_passage ON public.reading_paragraphs(passage_id, paragraph_order);
CREATE INDEX IF NOT EXISTS idx_reading_qgroups_test ON public.reading_question_groups(test_id, group_order);
CREATE INDEX IF NOT EXISTS idx_reading_qgroups_passage ON public.reading_question_groups(passage_id, group_order);
CREATE INDEX IF NOT EXISTS idx_reading_questions_group ON public.reading_questions(group_id, question_order);
CREATE INDEX IF NOT EXISTS idx_reading_import_jobs_admin ON public.reading_import_jobs(admin_user_id, updated_at DESC);

-- 10. Updated-at triggers
DROP TRIGGER IF EXISTS trg_reading_qgroups_updated_at ON public.reading_question_groups;
CREATE TRIGGER trg_reading_qgroups_updated_at
  BEFORE UPDATE ON public.reading_question_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reading_import_jobs_updated_at ON public.reading_import_jobs;
CREATE TRIGGER trg_reading_import_jobs_updated_at
  BEFORE UPDATE ON public.reading_import_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Row Level Security Policies
ALTER TABLE public.reading_paragraphs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_question_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_import_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read paragraphs of published tests" ON public.reading_paragraphs;
CREATE POLICY "Users read paragraphs of published tests"
  ON public.reading_paragraphs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_passages rp
      JOIN public.reading_tests rt ON rt.id = rp.test_id
      WHERE rp.id = passage_id AND (rt.is_published = TRUE OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Admins manage reading paragraphs" ON public.reading_paragraphs;
CREATE POLICY "Admins manage reading paragraphs"
  ON public.reading_paragraphs FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users read question groups of published tests" ON public.reading_question_groups;
CREATE POLICY "Users read question groups of published tests"
  ON public.reading_question_groups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_tests rt
      WHERE rt.id = test_id AND (rt.is_published = TRUE OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Admins manage reading question groups" ON public.reading_question_groups;
CREATE POLICY "Admins manage reading question groups"
  ON public.reading_question_groups FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Only admins manage reading import jobs" ON public.reading_import_jobs;
CREATE POLICY "Only admins manage reading import jobs"
  ON public.reading_import_jobs FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
-- =============================================================================
-- BandPath IELTS Practice Platform - Active Browser-Tab Study Time Tracker
-- Migration: 0006_active_study_time_rpc.sql
-- =============================================================================
-- Accurately tracks active visible browser time in seconds on daily_activity
-- without falsely creating completed test sessions or inflating streaks.
-- =============================================================================

ALTER TABLE public.daily_activity
  ADD COLUMN IF NOT EXISTS total_study_seconds INTEGER NOT NULL DEFAULT 0 CHECK (total_study_seconds >= 0);

-- Backfill existing minutes into seconds cleanly
UPDATE public.daily_activity
SET total_study_seconds = total_study_minutes * 60
WHERE total_study_seconds = 0 AND total_study_minutes > 0;

CREATE OR REPLACE FUNCTION public.record_active_study_time(p_seconds INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id TEXT := public.current_user_id();
  v_clamped_seconds INTEGER := LEAST(120, GREATEST(0, COALESCE(p_seconds, 0)));
  v_tz TEXT;
  v_local_date DATE;
  v_new_total_seconds INTEGER;
  v_new_total_minutes INTEGER;
  v_goal_minutes INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_clamped_seconds <= 0 THEN
    RETURN jsonb_build_object('ok', TRUE, 'added_seconds', 0);
  END IF;

  SELECT COALESCE(NULLIF(timezone, ''), 'UTC'), COALESCE(daily_study_goal_minutes, 60)
    INTO v_tz, v_goal_minutes
  FROM public.profiles
  WHERE id = v_user_id;

  v_local_date := (NOW() AT TIME ZONE COALESCE(v_tz, 'UTC'))::DATE;

  INSERT INTO public.daily_activity (
    user_id,
    activity_date,
    total_study_seconds,
    total_study_minutes,
    total_sessions
  )
  VALUES (
    v_user_id,
    v_local_date,
    v_clamped_seconds,
    FLOOR(v_clamped_seconds::NUMERIC / 60.0)::INTEGER,
    0
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE
    SET total_study_seconds = public.daily_activity.total_study_seconds + v_clamped_seconds,
        total_study_minutes = FLOOR((public.daily_activity.total_study_seconds + v_clamped_seconds)::NUMERIC / 60.0)::INTEGER,
        updated_at = NOW()
  RETURNING total_study_seconds, total_study_minutes INTO v_new_total_seconds, v_new_total_minutes;

  -- Award daily XP bonuses when active study time crosses thresholds
  IF v_new_total_minutes >= 30 THEN
    PERFORM public.award_xp_internal(v_user_id, 'study_30_minutes', v_local_date::TEXT);
  END IF;

  IF v_new_total_minutes >= COALESCE(v_goal_minutes, 60) THEN
    IF public.award_xp_internal(v_user_id, 'daily_goal_met', v_local_date::TEXT) > 0 THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (
        v_user_id,
        'Daily Study Goal Achieved!',
        format('Great work hitting your %s-minute active study target today.', COALESCE(v_goal_minutes, 60)),
        'goal',
        '/dashboard'
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'added_seconds', v_clamped_seconds,
    'total_study_seconds', v_new_total_seconds,
    'total_study_minutes', v_new_total_minutes,
    'activity_date', v_local_date
  );
END;
$$;
