# BandPath — Free IELTS Practice Platform

Modern, full-stack IELTS preparation web application built with **Next.js (App Router, JavaScript)**, **Tailwind CSS**, **Recharts**, and **Supabase** (PostgreSQL, Auth with Google OAuth, Storage, and Row Level Security).

## Tech Stack

- **Frontend:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS, Lucide React, Recharts, `next-themes`
- **Backend & Database:** Supabase PostgreSQL with Row Level Security (RLS)
- **Authentication:** Supabase Auth (Google OAuth, free sign-in)
- **Validation:** Zod

## Project Structure

```text
app/
  auth/callback/         # Supabase PKCE OAuth callback handler
  login/                 # Google OAuth login page
  privacy/               # Privacy policy
  terms/                 # Terms & conditions
  dashboard/             # Protected student dashboard (Phase 2-7)
  admin/                 # Role-protected admin CMS (Phase 8)
components/
  auth/                  # GoogleSignInButton and auth UI
  providers/             # ThemeProvider
  ui/                    # Reusable Button, Card, Badge, BrandLogo, ThemeToggle
  dashboard/             # Dashboard layout & overview cards
  reading/               # Reading exam engine & question renderers
  writing/               # Writing editor & evaluation components
  analytics/             # Recharts visualizations & activity heatmap
  rewards/               # XP, level & achievement badges
  profile/               # User profile form & summary
lib/
  constants/             # Platform constants, module registry, levels
  services/              # Server-side Supabase service helpers
  supabase/              # Browser, server, and middleware Supabase clients
  utils/                 # Formatting & Zod validation helpers
hooks/                   # Custom client hooks (timer, autosave, session)
styles/
  globals.css            # Design tokens, dark mode, heatmap & highlight styles
supabase/
  migrations/
    0001_initial_schema.sql
```

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in your Supabase project credentials from **Supabase Dashboard → Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> **Security:** Never expose `SUPABASE_SERVICE_ROLE_KEY` with a `NEXT_PUBLIC_` prefix or import it in client components.

### 3. Apply Database Migrations

Run `supabase/migrations/0001_initial_schema.sql` in the **Supabase SQL Editor** (or via Supabase CLI: `supabase db push`).

### 4. Configure Google OAuth in Supabase

1. Go to **Google Cloud Console → APIs & Services → Credentials** and create an **OAuth 2.0 Client ID** (Web application).
2. Add your Supabase callback URL to **Authorized redirect URIs**:
   `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
3. In **Supabase Dashboard → Authentication → Providers → Google**, enable Google and paste your Client ID and Client Secret.
4. In **Supabase Dashboard → Authentication → URL Configuration**, add:
   - Site URL: `http://localhost:3000`
   - Redirect URL: `http://localhost:3000/auth/callback`

### 5. Create Storage Buckets (Optional for Phase 5+)

Create two public buckets in **Supabase Storage**:
- `avatars` (user profile pictures)
- `writing-assets` (Task 1 charts, maps, and diagrams)

Then uncomment and run the storage RLS policies at the bottom of `0001_initial_schema.sql`.

### 6. Run the Development Server

```bash
npm run dev
```

Visit `http://localhost:3000`.
