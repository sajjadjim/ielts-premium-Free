import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import {
  FIREBASE_TOKEN_COOKIE,
  verifyFirebaseIdToken,
} from '@/lib/firebase/verify-token';

function getSupabasePublicKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  );
}

/**
 * Verifies a Firebase ID token cryptographically against Google's public JWKS,
 * sets an HttpOnly cookie so Server Components/Actions/Middleware can verify
 * the session and forward the token to Supabase Third-Party Auth, and
 * ensures the user's profile row exists on first login.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const idToken = body?.idToken;

    if (!idToken || typeof idToken !== 'string') {
      return NextResponse.json(
        { error: 'Missing Firebase ID token.' },
        { status: 400 }
      );
    }

    const verified = await verifyFirebaseIdToken(idToken);

    // Best-effort auto-initialization of profile, streak, rewards, and welcome notification
    // via Supabase RPC when Third-Party Auth (Firebase) and migrations are active.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = getSupabasePublicKey();
    if (
      supabaseUrl &&
      supabaseKey &&
      !supabaseUrl.includes('your-project-ref') &&
      !supabaseKey.includes('your-key')
    ) {
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const supabase = createSupabaseClient(
        supabaseUrl,
        serviceRoleKey || supabaseKey,
        serviceRoleKey
          ? {}
          : {
              accessToken: async () => idToken,
            }
      );

      try {
        await supabase.rpc('ensure_firebase_user_profile', {
          p_user_id: verified.uid,
          p_full_name: verified.name,
          p_email: verified.email || null,
          p_avatar_url: verified.picture || null,
        });
      } catch (rpcErr) {
        // Don't block login if migrations aren't applied yet; dashboard handles gracefully.
        console.warn('Profile bootstrap skipped:', rpcErr?.message || rpcErr);
      }
    }

    const response = NextResponse.json({
      ok: true,
      uid: verified.uid,
      email: verified.email,
      name: verified.name,
    });

    response.cookies.set(FIREBASE_TOKEN_COOKIE, idToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: Math.max(60, verified.maxAgeSeconds || 3600),
    });

    return response;
  } catch (err) {
    console.error('Firebase session verification failed:', err);
    return NextResponse.json(
      { error: 'Invalid or expired Firebase sign-in token. Please try again.' },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(FIREBASE_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
