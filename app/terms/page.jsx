import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'Terms & Conditions',
};

export default function TermsPage() {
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
            <h1 className="font-display text-3xl font-bold tracking-tight">Terms &amp; Conditions</h1>
            <p className="mt-1 text-sm text-muted-foreground">Last updated: December 26, 2026</p>
          </div>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">1. Educational Use Only</h2>
            <p>
              BandPath is an independent IELTS preparation platform provided free to use for
              personal study. Band scores shown on this platform are estimates for practice purposes
              and do not represent official IELTS examination results.
            </p>
          </section>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">2. Accounts &amp; Acceptable Use</h2>
            <p>
              You are responsible for maintaining the security of your Google account used to sign
              in. Do not attempt to bypass access controls, extract answer keys, or manipulate XP,
              streaks, or scoring systems.
            </p>
          </section>
          <section className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">3. No Official Affiliation</h2>
            <p>
              IELTS is a registered trademark of University of Cambridge, British Council, and IDP
              Education Australia. BandPath is not affiliated with, endorsed by, or approved by any
              of those organizations.
            </p>
          </section>
        </Card>
      </main>
    </div>
  );
}
