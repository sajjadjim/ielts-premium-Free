import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  FileText,
  History,
  Layers,
} from 'lucide-react';
import { requireAdmin } from '@/lib/services/auth.service';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const metadata = {
  title: 'Admin CMS',
};

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();

  const [testsRes, passagesRes, questionsRes, importsRes] = await Promise.all([
    supabase.from('reading_tests').select('id, is_published', { count: 'exact' }),
    supabase.from('reading_passages').select('id', { count: 'exact', head: true }),
    supabase.from('reading_questions').select('id', { count: 'exact', head: true }),
    supabase.from('reading_import_jobs').select('id', { count: 'exact', head: true }),
  ]);

  const tests = testsRes.data || [];
  const publishedCount = tests.filter((t) => t.is_published).length;
  const draftCount = tests.length - publishedCount;

  const stats = [
    { label: 'Total Reading Tests', value: tests.length, icon: BookOpen, tone: 'bg-blue-500/10 text-blue-600 dark:text-blue-400' },
    { label: 'Published Tests', value: publishedCount, icon: CheckCircle2, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
    { label: 'Draft Tests', value: draftCount, icon: FileText, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
    { label: 'Passages', value: passagesRes.count || 0, icon: Layers, tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' },
    { label: 'Questions', value: questionsRes.count || 0, icon: BookOpen, tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' },
    { label: 'Import Jobs', value: importsRes.count || 0, icon: History, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Admin Content Studio</h1>
          <p className="text-sm text-muted-foreground">
            Manage your admin-provided IELTS Reading tests, imports, and answer keys.
          </p>
        </div>
        <Link
          href="/admin/reading/import"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 self-start"
        >
          <FilePlus2 className="h-4 w-4" />
          Reading Passage Import
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-4">
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tone}`}>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-3 font-display text-2xl font-bold">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Badge variant="primary">Auto-Import</Badge>
            <h2 className="mt-3 font-display text-lg font-semibold">Reading Passage Import</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Paste a complete plain-text IELTS Reading test. Automatically detect passages,
              paragraphs, question groups, options, and validation warnings.
            </p>
          </div>
          <Link
            href="/admin/reading/import"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Open Importer <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Badge variant="outline">Archive</Badge>
            <h2 className="mt-3 font-display text-lg font-semibold">Import History</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Revisit original pasted source text, continue editing unpublished drafts, inspect
              validation reports, or delete drafts.
            </p>
          </div>
          <Link
            href="/admin/reading/import/history"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            View History <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <Badge variant="success">CMS</Badge>
            <h2 className="mt-3 font-display text-lg font-semibold">Reading Tests &amp; Keys</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Manage draft and published tests, configure private answer keys &amp; explanations,
              and control student visibility.
            </p>
          </div>
          <Link
            href="/admin/reading"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Manage Tests <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>
    </div>
  );
}
