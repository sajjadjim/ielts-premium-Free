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
