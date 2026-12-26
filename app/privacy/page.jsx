import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <BrandLogo />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>
        <Card className="p-6 sm:p-10 space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">Privacy Policy</h1>
            <p className="mt-1 text-sm text-muted-foreground">Last updated: December 26, 2026</p>
          </div>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">1. Information We Collect</h2>
            <p>
              When you sign in with Google via Supabase Authentication, we receive your basic account
              profile information: display name, email address, and profile picture URL. Any
              additional profile details (country, city, target band, exam date, bio) are completely
              optional.
            </p>
          </section>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">2. Practice &amp; Activity Data</h2>
            <p>
              We store your reading attempts, answers, writing drafts, submissions, study session
              durations, streaks, XP, achievements, and notifications in Supabase PostgreSQL so you
              can track your learning progress across devices.
            </p>
          </section>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">3. Data Security &amp; Access</h2>
            <p>
              All personal data is protected by PostgreSQL Row Level Security (RLS). Other students
              cannot view your profile, essays, test attempts, or study activity. We never sell your
              personal information to third parties.
            </p>
          </section>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">4. Account Deletion</h2>
            <p>
              You may request deletion of your account and associated practice data at any time by
              contacting the platform administrator.
            </p>
          </section>
        </Card>
      </main>
    </div>
  );
}
