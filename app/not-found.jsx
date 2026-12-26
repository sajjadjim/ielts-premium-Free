import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft, SearchX } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import {
  FIREBASE_TOKEN_COOKIE,
  verifyFirebaseIdToken,
} from '@/lib/firebase/verify-token';

export default async function NotFound() {
  let isLoggedIn = false;

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(FIREBASE_TOKEN_COOKIE)?.value;
    if (token) {
      await verifyFirebaseIdToken(token);
      isLoggedIn = true;
    }
  } catch {
    isLoggedIn = false;
  }

  const targetHref = isLoggedIn ? '/dashboard' : '/login';
  const targetLabel = isLoggedIn ? 'Back to Dashboard' : 'Go to Login';

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center">
      <BrandLogo href={targetHref} className="mb-8" />
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-5">
        <SearchX className="h-7 w-7" />
      </div>
      <h1 className="font-display text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link
        href={targetHref}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90"
      >
        <ArrowLeft className="h-4 w-4" />
        {targetLabel}
      </Link>
    </main>
  );
}
