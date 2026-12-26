'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import {
  createGoogleProvider,
  getFirebaseAuth,
  isFirebaseConfigured,
} from '@/lib/firebase/client';
import { Button } from '@/components/ui/button';

export function GoogleSignInButton({ nextPath = '/dashboard' }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    if (!isFirebaseConfigured()) {
      setError(
        'Firebase Auth is not configured yet. Add NEXT_PUBLIC_FIREBASE_* values to .env.local.'
      );
      return;
    }

    try {
      setLoading(true);
      const auth = getFirebaseAuth();
      const provider = createGoogleProvider();
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken(true);

      const res = await fetch('/api/auth/firebase-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await signOut(auth).catch(() => {});
        setError(data?.error || 'Could not establish a verified session.');
        setLoading(false);
        return;
      }

      const safeNext =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
          ? nextPath
          : '/dashboard';
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Google sign-in window was closed before completing.');
      } else if (err?.code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups and try again.');
      } else if (err?.code === 'auth/operation-not-allowed') {
        setError(
          'Google sign-in is not enabled in Firebase Console yet. Go to Firebase Console → Authentication → Sign-in method → Enable Google.'
        );
      } else if (err?.code === 'auth/unauthorized-domain') {
        setError(
          'This domain is not authorized in Firebase Auth. Add it under Authentication → Settings → Authorized domains.'
        );
      } else {
        setError(err?.message || 'Unexpected error while signing in with Google.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <Button
        onClick={handleGoogleSignIn}
        disabled={loading}
        variant="outline"
        size="lg"
        className="w-full border-border bg-card text-foreground shadow-sm hover:bg-muted"
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        ) : (
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
        )}
        <span>{loading ? 'Signing in with Google...' : 'Continue with Google'}</span>
      </Button>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger"
        >
          {error}
        </div>
      )}
    </div>
  );
}
