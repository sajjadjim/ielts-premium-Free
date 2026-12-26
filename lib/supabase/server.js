import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { FIREBASE_TOKEN_COOKIE } from '@/lib/firebase/verify-token';

function getSupabasePublicKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  );
}

export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = getSupabasePublicKey();
  return Boolean(
    url &&
      key &&
      !url.includes('your-project-ref') &&
      !key.includes('your-key') &&
      !key.includes('your-supabase-anon-key')
  );
}

/**
 * Server Supabase client for Server Components, Server Actions, and Route Handlers.
 * Reads the HttpOnly `fb_id_token` cookie and passes it to Supabase via `accessToken`
 * so PostgreSQL RLS policies evaluate `(auth.jwt() ->> 'sub')` securely.
 */
export async function createClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const idToken = cookieStore.get(FIREBASE_TOKEN_COOKIE)?.value || null;

  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    getSupabasePublicKey(),
    {
      accessToken: async () => idToken,
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}
