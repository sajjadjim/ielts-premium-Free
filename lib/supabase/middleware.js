import { NextResponse } from 'next/server';

const FIREBASE_TOKEN_COOKIE = 'fb_id_token';
const PROTECTED_PREFIXES = ['/dashboard', '/admin'];

/**
 * Fast, Edge-safe JWT expiry pre-check (does NOT replace cryptographic verification).
 * Full RS256 JWKS verification runs server-side in requireUser() and /api/auth/firebase-session.
 */
function hasUnexpiredJwtCookie(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (!payload?.sub || typeof payload.sub !== 'string') return false;
    if (payload.exp && payload.exp <= Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function updateSession(request) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const idToken = request.cookies.get(FIREBASE_TOKEN_COOKIE)?.value;
  const hasValidShape = hasUnexpiredJwtCookie(idToken);

  if (!hasValidShape && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    const response = NextResponse.redirect(loginUrl);
    if (idToken) {
      response.cookies.set(FIREBASE_TOKEN_COOKIE, '', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 0,
      });
    }
    return response;
  }

  return NextResponse.next({ request });
}
