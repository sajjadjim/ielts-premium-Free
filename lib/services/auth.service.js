import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  FIREBASE_TOKEN_COOKIE,
  verifyFirebaseIdToken,
} from '@/lib/firebase/verify-token';

/**
 * Cryptographically verifies the Firebase ID token from the HttpOnly cookie,
 * returns `{ supabase, user, profile }` where `supabase` forwards that token
 * to Supabase Third-Party Auth so RLS evaluates `(auth.jwt() ->> 'sub')`.
 */
export async function requireUser() {
  const cookieStore = await cookies();
  const idToken = cookieStore.get(FIREBASE_TOKEN_COOKIE)?.value;

  if (!idToken) {
    redirect('/login');
  }

  let verified;
  try {
    verified = await verifyFirebaseIdToken(idToken);
  } catch {
    redirect('/login');
  }

  const supabase = await createClient();
  if (!supabase) {
    redirect('/login?error=config_missing');
  }

  let { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', verified.uid)
    .maybeSingle();

  // Auto-initialize profile on first access if missing
  if (!profile) {
    try {
      await supabase.rpc('ensure_firebase_user_profile', {
        p_user_id: verified.uid,
        p_full_name: verified.name,
        p_email: verified.email || null,
        p_avatar_url: verified.picture || null,
      });
      const retry = await supabase
        .from('profiles')
        .select('*')
        .eq('id', verified.uid)
        .maybeSingle();
      profile = retry.data || null;
    } catch {
      // Fallback profile shape if migrations haven't been run yet
    }
  }

  const user = {
    id: verified.uid,
    email: verified.email || profile?.email || '',
    created_at: profile?.created_at || null,
    user_metadata: {
      full_name: verified.name || profile?.full_name || '',
      avatar_url: verified.picture || profile?.avatar_url || null,
    },
  };

  return { supabase, user, profile };
}

export async function requireAdmin() {
  const context = await requireUser();
  if (context.profile?.role !== 'admin') {
    redirect('/dashboard?error=unauthorized');
  }
  return context;
}
