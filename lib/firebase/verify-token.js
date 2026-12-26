import { createRemoteJWKSet, jwtVerify } from 'jose';

export const FIREBASE_TOKEN_COOKIE = 'fb_id_token';

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

/**
 * Cryptographically verifies a Firebase ID token against Google's official public JWKS.
 * Zero service account key required.
 * Returns normalized user payload or throws if invalid/expired.
 */
export async function verifyFirebaseIdToken(idToken) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId || projectId.includes('your-project-id')) {
    throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not configured.');
  }

  const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid Firebase token: missing sub claim.');
  }

  const secondsUntilExpiry = payload.exp
    ? Math.max(0, payload.exp - Math.floor(Date.now() / 1000))
    : 3600;

  return {
    uid: payload.sub,
    email: payload.email || '',
    name: payload.name || (payload.email ? payload.email.split('@')[0] : 'Student'),
    picture: payload.picture || null,
    roleClaim: payload.role || null,
    exp: payload.exp || null,
    maxAgeSeconds: secondsUntilExpiry,
    rawPayload: payload,
  };
}
