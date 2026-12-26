import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, Clock } from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { getReadingDashboardData } from '@/lib/services/reading.service';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const metadata = {
  title: 'All Reading Tests',
};

const DIFFICULTIES = ['all', 'beginner', 'intermediate', 'advanced'];

export default async function ReadingTestsListPage({ searchParams }) {
  const params = await searchParams;
  const activeDifficulty = DIFFICULTIES.includes(params?.difficulty)
    ? params.difficulty
    : 'all';

  const { supabase, user } = await requireUser();
  const data = await getReadingDashboardData(supabase, user.id);

  const filtered =
    activeDifficulty === 'all'
      ? data.tests
      : data.tests.filter((t) => t.difficulty === activeDifficulty);

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/reading"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Reading dashboard
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Reading Test Library</h1>
          <p className="text-sm text-muted-foreground">
            Filter published IELTS Reading tests by difficulty level.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DIFFICULTIES.map((diff) => (
            <Link
              key={diff}
              href={diff === 'all' ? '/dashboard/reading/tests' : `/dashboard/reading/tests?difficulty=${diff}`}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition border ${
                activeDifficulty === diff
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {diff}
            </Link>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <BookOpen className="h-8 w-8 text-muted-foreground/60 mb-3" />
          <h2 className="font-display text-base font-semibold">No reading tests available yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeDifficulty === 'all'
              ? 'Published tests added by the administrator will appear here.'
              : `No published ${activeDifficulty} reading tests found.`}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((test) => {
            const latest = test.latestAttempt;
            return (
              <Card key={test.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="primary" className="capitalize">
                      {test.difficulty}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      {test.duration_minutes} min
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-base font-semibold">{test.title}</h3>
                  {test.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{test.description}</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {test.total_questions} questions
                  </p>
                </div>

                <div className="mt-5 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/reading/test/${test.id}?mode=practice`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      Practice
                    </Link>
                    <Link
                      href={`/dashboard/reading/test/${test.id}?mode=strict`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 px-3 text-xs font-semibold text-danger hover:bg-danger/15"
                    >
                      Strict Mode
                    </Link>
                  </div>
                  {latest?.status === 'completed' && (
                    <Link
                      href={`/dashboard/reading/results/${latest.id}`}
                      className="inline-flex h-8 w-full items-center justify-center rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted"
                    >
                      Results
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
