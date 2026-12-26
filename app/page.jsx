import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Headphones,
  Mic,
  PenTool,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { APP_NAME, LEARNING_MODULES } from '@/lib/constants/platform';

const MODULE_ICONS = {
  reading: BookOpen,
  writing: PenTool,
  listening: Headphones,
  speaking: Mic,
};

const MODULE_STYLES = {
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  purple: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  teal: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
};

const PLATFORM_HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Real Exam Interface',
    description:
      'Split-screen reading passages, 60-minute countdown timers, text highlighting, flagging, and autosave so nothing is lost on refresh.',
  },
  {
    icon: Flame,
    title: 'Streaks & Daily Goals',
    description:
      'Timezone-aware consecutive study streaks and a 12-month GitHub-style activity heatmap backed by real study sessions.',
  },
  {
    icon: BarChart3,
    title: 'Honest Progress Analytics',
    description:
      'Interactive charts connected directly to your practice history — raw scores, estimated bands, weekly volume, and writing trends.',
  },
  {
    icon: Trophy,
    title: 'XP, Levels & Badges',
    description:
      'Earn server-verified XP, unlock achievement badges, and progress from Beginner to IELTS Champion as you stay consistent.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#modules" className="transition hover:text-foreground">
              Modules
            </a>
            <a href="#features" className="transition hover:text-foreground">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-foreground">
              How it works
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90"
            >
              Sign in free
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/60">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(37,99,235,0.14),transparent_65%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(59,130,246,0.22),transparent_65%)]"
          />
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="accent" className="mb-5 px-3 py-1">
                <Sparkles className="h-3 w-3" />
                Free to start · Academic &amp; General Training
              </Badge>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Build real IELTS confidence,{' '}
                <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                  one focused session
                </span>{' '}
                at a time.
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Practice IELTS Reading and Writing in a calm, distraction-free workspace. Track
                every study minute, protect your daily streak, and measure your band progress with
                database-backed analytics.
              </p>

              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-7 text-base font-semibold text-primary-foreground shadow-elevated transition hover:bg-primary/90 sm:w-auto"
                >
                  Continue with Google
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#modules"
                  className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-border bg-card px-6 text-base font-medium text-foreground transition hover:bg-muted sm:w-auto"
                >
                  Explore modules
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  No credit card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  One-click Google sign-in
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Progress synced to Supabase
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Grid */}
        <section id="modules" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Four core skills, one unified workspace
            </h2>
            <p className="mt-3 text-muted-foreground">
              Reading and Writing are ready in this release, while the architecture is built to
              seamlessly activate Listening and Speaking next.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {LEARNING_MODULES.map((mod) => {
              const Icon = MODULE_ICONS[mod.id] || BookOpen;
              const isLive = mod.status === 'active';
              return (
                <Card
                  key={mod.id}
                  className="flex flex-col justify-between p-6 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevated"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${MODULE_STYLES[mod.color]}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant={isLive ? 'success' : 'outline'}>{mod.badge}</Badge>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold">{mod.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {mod.description}
                    </p>
                  </div>
                  <div className="mt-6">
                    {isLive ? (
                      <Link
                        href="/login"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                      >
                        Start practicing
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <span className="text-xs font-medium text-muted-foreground">
                        Planned for upcoming release
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Highlights */}
        <section
          id="features"
          className="border-y border-border/60 bg-muted/40 py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Designed for consistent band improvement
              </h2>
              <p className="mt-3 text-muted-foreground">
                Every metric, streak, badge, and score is securely recorded in PostgreSQL with Row
                Level Security.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {PLATFORM_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title} className="p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Start practicing in under a minute
            </h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Sign in with Google',
                description:
                  'Zero long forms. Your profile, streak tracker, and XP record are automatically initialized on first login.',
              },
              {
                step: '02',
                title: 'Practice Reading & Writing',
                description:
                  'Choose a timed Academic Reading test or a Task 1/Task 2 prompt with autosave, highlighting, and live word count.',
              },
              {
                step: '03',
                title: 'Review & build momentum',
                description:
                  'Inspect detailed answer explanations, record your daily study time, extend your streak, and climb levels.',
              },
            ].map((item) => (
              <Card key={item.step} className="p-6">
                <span className="font-display text-3xl font-extrabold text-primary/25">
                  {item.step}
                </span>
                <h3 className="mt-2 font-display text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <BrandLogo />
          <p className="text-xs">
            © {new Date().getFullYear()} {APP_NAME}. Independent IELTS practice platform. Not
            affiliated with IDP, British Council, or Cambridge.
          </p>
          <div className="flex items-center gap-5 text-xs">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
