import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  FIREBASE_TOKEN_COOKIE,
  verifyFirebaseIdToken,
} from '@/lib/firebase/verify-token';
import { isEmailInAdminAllowlist } from '@/lib/constants/admin';

/**
 * Cryptographically verifies the Firebase ID token from the HttpOnly cookie,
 * returns `{ supabase, user, profile, isAdmin }`.
 * NEVER trusts any frontend-supplied email or role.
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
      // Allow UI to render gracefully even if migrations haven't been run yet
    }
  }

  const allowlistedAdmin = isEmailInAdminAllowlist(verified.email);
  const isAdmin = allowlistedAdmin || profile?.role === 'admin';

  // Ensure verified allowlisted admin has role='admin' persisted in DB when profile exists
  if (allowlistedAdmin && profile && profile.role !== 'admin') {
    profile = { ...profile, role: 'admin' };
  }

  const user = {
    id: verified.uid,
    email: verified.email || profile?.email || '',
    created_at: profile?.created_at || null,
    isAdmin,
    user_metadata: {
      full_name: verified.name || profile?.full_name || '',
      avatar_url: verified.picture || profile?.avatar_url || null,
    },
  };

  return { supabase, user, profile, isAdmin };
}

/**
 * Strictly enforces administrator privileges using the verified JWT email allowlist
 * and/or database `profiles.role = 'admin'`.
 */
export async function requireAdmin() {
  const context = await requireUser();
  if (!context.isAdmin) {
    redirect('/dashboard?error=unauthorized');
  }
  return context;
}
