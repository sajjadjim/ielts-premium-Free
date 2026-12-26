import Link from 'next/link';
import { BookOpen, FilePlus2, KeyRound } from 'lucide-react';
import { requireAdmin } from '@/lib/services/auth.service';
import {
  publishReadingTestAction,
  unpublishReadingTestAction,
} from '@/lib/actions/reading-import.actions';
import { formatDisplayDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Manage Reading Tests',
};

export default async function AdminReadingListPage() {
  const { supabase } = await requireAdmin();

  const { data: tests } = await supabase
    .from('reading_tests')
    .select('id, title, difficulty, test_type, total_passages, total_questions, duration_minutes, is_published, answer_key_verified, practice_only, created_at')
    .order('created_at', { ascending: false });

  const list = tests || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Reading Tests</h1>
          <p className="text-sm text-muted-foreground">
            Manage draft and published IELTS Reading tests, answer keys, and student visibility.
          </p>
        </div>
        <Link
          href="/admin/reading/import"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 self-start"
        >
          <FilePlus2 className="h-4 w-4" />
          Import Reading Test
        </Link>
      </div>

      {list.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <BookOpen className="h-8 w-8 text-muted-foreground/60 mb-3" />
          <h2 className="font-display text-base font-semibold">No reading tests yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Use the Reading Passage Import studio to paste and structure your first test.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((t) => (
            <Card key={t.id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-base font-semibold">{t.title}</h2>
                    <Badge variant={t.is_published ? 'success' : 'warning'}>
                      {t.is_published ? 'Published' : 'Draft'}
                    </Badge>
                    {t.answer_key_verified ? (
                      <Badge variant="primary">Keys Verified</Badge>
                    ) : t.practice_only ? (
                      <Badge variant="outline">Practice Only</Badge>
                    ) : (
                      <Badge variant="danger">Keys Missing</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground capitalize">
                    {t.total_passages || 0} passages · {t.total_questions || 0} questions ·{' '}
                    {t.duration_minutes} min · {t.difficulty} · {formatDisplayDate(t.created_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/admin/reading/${t.id}/answers`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Answer Keys
                  </Link>
                  {t.is_published ? (
                    <form action={unpublishReadingTestAction.bind(null, t.id)}>
                      <Button type="submit" size="sm" variant="outline">
                        Unpublish
                      </Button>
                    </form>
                  ) : (
                    <form
                      action={publishReadingTestAction.bind(null, t.id, {
                        practiceOnly: !t.answer_key_verified,
                      })}
                    >
                      <Button type="submit" size="sm">
                        Publish
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
