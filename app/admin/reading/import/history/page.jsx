import Link from 'next/link';
import { FilePlus2, History, KeyRound, Trash2 } from 'lucide-react';
import { requireAdmin } from '@/lib/services/auth.service';
import { deleteReadingImportAction } from '@/lib/actions/reading-import.actions';
import { formatDisplayDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Import History',
};

export default async function ReadingImportHistoryPage() {
  const { supabase } = await requireAdmin();

  const { data: jobs } = await supabase
    .from('reading_import_jobs')
    .select(
      'id, test_id, test_title, validation_report, import_status, created_at, updated_at, reading_tests ( is_published, total_passages, total_questions )'
    )
    .order('updated_at', { ascending: false });

  const list = jobs || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Import History</h1>
          <p className="text-sm text-muted-foreground">
            Open previous imports, continue editing drafts, or remove unpublished imports.
          </p>
        </div>
        <Link
          href="/admin/reading/import"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 self-start"
        >
          <FilePlus2 className="h-4 w-4" />
          New Import
        </Link>
      </div>

      {list.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <History className="h-8 w-8 text-muted-foreground/60 mb-3" />
          <h2 className="font-display text-base font-semibold">No imports yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Paste a complete IELTS Reading test in the Importer to create your first draft.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((job) => {
            const summary = job.validation_report?.summary || {};
            const isPublished = Boolean(job.reading_tests?.is_published);
            return (
              <Card key={job.id} className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-base font-semibold">
                        {job.test_title}
                      </h2>
                      <Badge variant={isPublished ? 'success' : 'warning'}>
                        {isPublished ? 'Published' : 'Draft'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {summary.passagesCount || job.reading_tests?.total_passages || 0} passages ·{' '}
                      {summary.questionsCount || job.reading_tests?.total_questions || 0} questions ·{' '}
                      Imported {formatDisplayDate(job.created_at)} · Updated{' '}
                      {formatDisplayDate(job.updated_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/admin/reading/import?jobId=${job.id}`}
                      className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                    >
                      Open / Edit
                    </Link>
                    {job.test_id && (
                      <Link
                        href={`/admin/reading/${job.test_id}/answers`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Answer Keys
                      </Link>
                    )}
                    {!isPublished && (
                      <form action={deleteReadingImportAction.bind(null, job.id, job.test_id)}>
                        <Button
                          type="submit"
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:bg-danger/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </form>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
