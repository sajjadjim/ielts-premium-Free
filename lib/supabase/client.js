import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client';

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
 * Browser Supabase client wired to Firebase Auth via `accessToken`.
 * Attaches the fresh Firebase JWT ID token to every Supabase DB & Storage request.
 */
export function createClient() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Copy .env.example to .env.local and add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    getSupabasePublicKey(),
    {
      accessToken: async () => {
        if (!isFirebaseConfigured()) return null;
        try {
          const auth = getFirebaseAuth();
          const user = auth.currentUser;
          if (!user) return null;
          return await user.getIdToken();
        } catch {
          return null;
        }
      },
    }
  );
}
