'use client';

import { useEffect } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client';

/**
 * Keeps the HttpOnly `fb_id_token` cookie synchronized with Firebase's
 * automatic 1-hour ID token rotation so users remain persistently signed in.
 */
export function FirebaseTokenSync() {
  useEffect(() => {
    if (!isFirebaseConfigured()) return undefined;

    let auth;
    try {
      auth = getFirebaseAuth();
    } catch {
      return undefined;
    }

    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      if (!user) return;
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/auth/firebase-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
      } catch {
        // Silent retry on next token rotation
      }
    });

    // Proactively refresh token every 45 minutes while tab stays open
    const interval = setInterval(async () => {
      const current = auth.currentUser;
      if (!current) return;
      try {
        const idToken = await current.getIdToken(true);
        await fetch('/api/auth/firebase-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
      } catch {
        // Ignore transient network errors
      }
    }, 45 * 60 * 1000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  return null;
}
