import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  FIREBASE_TOKEN_COOKIE,
  verifyFirebaseIdToken,
} from '@/lib/firebase/verify-token';

/**
 * Records active visible browser-tab study seconds for the authenticated user.
 * Protected by cryptographic Firebase JWT verification + server-side RPC cap (<= 120s/call).
 */
export async function POST(request) {
  try {
    const token = request.cookies.get(FIREBASE_TOKEN_COOKIE)?.value;
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    await verifyFirebaseIdToken(token);

    const body = await request.json().catch(() => ({}));
    const rawSeconds = Math.floor(Number(body?.seconds) || 0);
    const seconds = Math.min(120, Math.max(0, rawSeconds));

    if (seconds <= 0) {
      return NextResponse.json({ ok: true, added_seconds: 0 });
    }

    const supabase = await createClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: 'Supabase not configured' }, { status: 503 });
    }

    const { data, error } = await supabase.rpc('record_active_study_time', {
      p_seconds: seconds,
    });

    if (error) {
      // Non-fatal if migration 0006 hasn't been run yet
      return NextResponse.json(
        { ok: false, error: error.message || 'Could not record active time' },
        { status: 400 }
      );
    }

    return NextResponse.json(data || { ok: true, added_seconds: seconds });
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid session' }, { status: 401 });
  }
}
