# BandPath — Free IELTS Practice Platform

Modern, full-stack IELTS preparation web application built with **Next.js (App Router, JavaScript)**, **Tailwind CSS**, **Recharts**, and **Supabase** (`qicndufzkorzfeyszmqz`).

> **Important:** All IELTS learning materials (Reading passages, questions, answer keys, explanations, Writing prompts, charts/diagrams, and PDF study resources) are strictly **admin-provided only**. No practice content is generated or seeded automatically.

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

`.env.local` is already configured with your Supabase project credentials (`qicndufzkorzfeyszmqz`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://qicndufzkorzfeyszmqz.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_PzCGNu4nRzzSCidMqph25A_dKuvPqO8
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 3. Push Database Migrations

Run both migration files in **Supabase SQL Editor** (or link via Supabase CLI):

```bash
supabase login
supabase link --project-ref qicndufzkorzfeyszmqz
supabase db push
```

Migration files:
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_cms_and_resource_library.sql`

### 4. Configure Google OAuth & Storage in Supabase

1. **Authentication → Providers → Google:** Enable Google with your OAuth 2.0 Client ID/Secret and redirect URI `https://qicndufzkorzfeyszmqz.supabase.co/auth/v1/callback`.
2. **Authentication → URL Configuration:** Add `http://localhost:3000/auth/callback` to Redirect URLs.
3. **Storage:** Create:
   - Private bucket (`Public: OFF`): `ielts-resources`
   - Public buckets: `avatars`, `reading-assets`, `writing-assets`, `resource-thumbnails`
4. After your first Google sign-in, promote yourself to admin:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@gmail.com';
   ```

### 5. Run the Development Server

```bash
npm run dev
```
