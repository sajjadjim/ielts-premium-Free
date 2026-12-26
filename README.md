# BandPath — Free IELTS Practice Platform

Modern, full-stack IELTS preparation platform using:
- **Frontend:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS, Lucide React, Recharts
- **Authentication:** **Firebase Auth** (Google Sign-In, Project: `ielts-premium`) verified cryptographically via Google's public JWKS (`jose`)
- **Database & Storage:** **Supabase** (PostgreSQL + Third-Party Auth + RLS + Storage, Project: `qicndufzkorzfeyszmqz`)

> **Important:** All IELTS learning materials (Reading passages, questions, answer keys, explanations, Writing prompts, charts/diagrams, and PDF resources) are strictly **admin-provided only**.

## Quick Setup Checklist

### 1. Environment Variables (`.env.local` already configured)
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_FIREBASE_*` (from `ielts-premium`)

### 2. Enable Google Sign-In in Firebase Console
1. Go to **Firebase Console → Project `ielts-premium` → Authentication → Sign-in method**.
2. Click **Google** → **Enable** → Select a support email → **Save**.
3. Under **Authentication → Settings → Authorized domains**, ensure `localhost` (and your production domain) is listed.

### 3. Connect Firebase Auth to Supabase (Third-Party Auth)
1. Go to **Supabase Dashboard → Project `qicndufzkorzfeyszmqz` → Authentication → Third-Party Auth**.
2. Click **Add Provider → Firebase**.
3. Enter Firebase Project ID: `ielts-premium`.

### 4. Run Database Migrations (in order)
In **Supabase Dashboard → SQL Editor**, execute:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_cms_and_resource_library.sql`
3. `supabase/migrations/0003_reading_scoring_and_activity_rpc.sql`
4. `supabase/migrations/0004_firebase_auth_migration.sql` (converts user IDs to `TEXT` and binds RLS to `auth.jwt() ->> 'sub'`)
5. *(Optional draft)* `supabase/imports/british_council_reading_test_1.sql`

### 5. Grant Admin Access
After signing in once with Google, promote yourself to admin:
```sql
UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@gmail.com';
```

### 6. Start the App
```bash
npm run dev
```
