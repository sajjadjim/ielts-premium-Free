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
