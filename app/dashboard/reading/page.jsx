import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  PlayCircle,
  Target,
} from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { getReadingDashboardData } from '@/lib/services/reading.service';
import { formatDisplayDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ReadingPerformanceChart } from '@/components/reading/reading-performance-chart';

export const metadata = {
  title: 'IELTS Reading',
};

const DIFFICULTY_BADGE = {
  beginner: 'success',
  intermediate: 'primary',
  advanced: 'accent',
};

export default async function ReadingDashboardPage() {
  const { supabase, user, profile } = await requireUser();
  const data = await getReadingDashboardData(supabase, user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">IELTS Reading</h1>
          <p className="text-sm text-muted-foreground">
            Timed Academic Reading practice tests with highlighting, autosave, and detailed review.
          </p>
        </div>
        <Link
          href="/dashboard/reading/tests"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 self-start"
        >
          Browse all tests
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold">{data.tests.length}</p>
          <p className="text-xs text-muted-foreground">Available Tests</p>
        </Card>
        <Card className="p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold">{data.completedCount}</p>
          <p className="text-xs text-muted-foreground">Completed Tests</p>
        </Card>
        <Card className="p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <PlayCircle className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold">{data.inProgressCount}</p>
          <p className="text-xs text-muted-foreground">In Progress</p>
        </Card>
        <Card className="p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Target className="h-4 w-4" />
          </div>
          <p className="mt-3 font-display text-2xl font-bold">
            {data.averageBand !== null ? data.averageBand.toFixed(1) : '—'}
          </p>
          <p className="text-xs text-muted-foreground">Average Est. Band</p>
        </Card>
      </div>

      {/* Performance Chart */}
      <Card className="p-6">
        <h2 className="font-display text-base font-semibold mb-4">Reading Performance</h2>
        <ReadingPerformanceChart data={data.chartData} />
      </Card>

      {/* Available Tests */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Published Reading Tests</h2>
          {data.tests.length > 0 && (
            <Link href="/dashboard/reading/tests" className="text-xs font-medium text-primary hover:underline">
              Filter by difficulty →
            </Link>
          )}
        </div>

        {data.tests.length === 0 ? (
          <Card className="flex flex-col items-center justify-center p-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-4">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-semibold">No reading tests available yet</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Reading tests uploaded and published by the administrator will appear here.
            </p>
            {profile?.role === 'admin' && (
              <Link
                href="/admin/reading"
                className="mt-4 inline-flex h-9 items-center rounded-xl border border-primary/30 bg-primary/10 px-4 text-xs font-semibold text-primary hover:bg-primary/15"
              >
                Manage reading tests in Admin CMS →
              </Link>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.tests.slice(0, 6).map((test) => {
              const latest = test.latestAttempt;
              return (
                <Card key={test.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={DIFFICULTY_BADGE[test.difficulty] || 'default'} className="capitalize">
                        {test.difficulty}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {test.duration_minutes} min
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-base font-semibold">{test.title}</h3>
                    {test.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {test.description}
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {test.total_questions} questions ·{' '}
                      {test.test_type === 'general_training' ? 'General Training' : 'Academic'}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-col gap-2">
                    {latest?.status === 'in_progress' ? (
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/dashboard/reading/test/${test.id}?mode=practice`}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 text-xs font-semibold text-white hover:bg-amber-600"
                        >
                          Resume Practice
                        </Link>
                        <Link
                          href={`/dashboard/reading/test/${test.id}?mode=strict`}
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-danger/40 bg-danger/10 px-3 text-xs font-semibold text-danger hover:bg-danger/15"
                        >
                          Strict
                        </Link>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/dashboard/reading/test/${test.id}?mode=practice`}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                          >
                            Practice Mode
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
                            View latest results
                          </Link>
                        )}
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Attempts */}
      {data.attempts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold">Recent Practice History</h2>
          <Card className="divide-y divide-border overflow-hidden">
            {data.attempts.slice(0, 6).map((att) => (
              <div
                key={att.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {att.reading_tests?.title || 'Reading Test'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(att.submitted_at || att.started_at)}
                    {att.status === 'completed' &&
                      ` · Score: ${att.raw_score}/${att.reading_tests?.total_questions || 40}`}
                    {att.estimated_band !== null &&
                      ` · Est. Band ${Number(att.estimated_band).toFixed(1)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={att.status === 'completed' ? 'success' : 'warning'} className="capitalize">
                    {att.status.replace('_', ' ')}
                  </Badge>
                  <Link
                    href={
                      att.status === 'completed'
                        ? `/dashboard/reading/results/${att.id}`
                        : `/dashboard/reading/test/${att.test_id}`
                    }
                    className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted"
                  >
                    {att.status === 'completed' ? 'Review' : 'Continue'}
                  </Link>
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
