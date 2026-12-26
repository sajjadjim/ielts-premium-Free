import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Card } from '@/components/ui/card';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { isSupabaseConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES = {
  auth_callback_failed:
    'We could not complete your Google sign-in. Please try again.',
  config_missing:
    'Supabase environment variables are not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local.',
  access_denied:
    'Google sign-in was cancelled. You can try again whenever you are ready.',
};

export const metadata = {
  title: 'Sign In',
};

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const errorKey = params?.error;
  const nextPath = params?.next || '/dashboard';
  const configured = isSupabaseConfigured();
  const errorMessage = errorKey
    ? ERROR_MESSAGES[errorKey] || 'Authentication failed. Please try again.'
    : !configured
      ? ERROR_MESSAGES.config_missing
      : null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="mb-5 flex justify-center">
              <BrandLogo />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome to BandPath
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in or create your free account with Google to start practicing IELTS Reading and
              Writing immediately.
            </p>
          </div>

          <Card className="p-6 sm:p-8 space-y-6">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <GoogleSignInButton nextPath={nextPath} />

            <div className="space-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                Automatic profile setup using your Google name and photo.
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                Google sign-in via Firebase Auth · Data secured with Supabase RLS.
              </p>
            </div>

            <p className="text-center text-xs leading-relaxed text-muted-foreground">
              By continuing, you agree to our{' '}
              <Link href="/terms" className="font-medium text-primary hover:underline">
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="font-medium text-primary hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
