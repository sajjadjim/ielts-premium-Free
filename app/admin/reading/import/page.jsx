import { AlertTriangle } from 'lucide-react';
import { requireAdmin } from '@/lib/services/auth.service';
import { ReadingImporterClient } from '@/components/admin/reading-importer-client';

export const metadata = {
  title: 'Reading Passage Import',
};

export default async function ReadingImportPage({ searchParams }) {
  const params = await searchParams;
  const jobId = params?.jobId;
  const { supabase } = await requireAdmin();

  let dbWarning = null;
  const { error: schemaCheckErr, status: httpStatus } = await supabase
    .from('reading_import_jobs')
    .select('id', { count: 'exact', head: true });

  if (schemaCheckErr) {
    const errDetail = [
      schemaCheckErr.message,
      schemaCheckErr.code && `code: ${schemaCheckErr.code}`,
      schemaCheckErr.hint,
      httpStatus && `HTTP ${httpStatus}`,
    ]
      .filter(Boolean)
      .join(' | ');

    if (
      /relation .* does not exist/i.test(schemaCheckErr.message || '') ||
      schemaCheckErr.code === '42P01' ||
      schemaCheckErr.code === 'PGRST205'
    ) {
      dbWarning =
        'Database tables are not created in Supabase yet. Paste and run supabase/ALL_IN_ONE_MIGRATIONS.sql in Supabase Dashboard → SQL Editor.';
    } else if (httpStatus === 401 || /jwt|unauth|jws|signature/i.test(errDetail)) {
      dbWarning = `Supabase rejected the Firebase login token (${errDetail || 'HTTP 401'}). Go to Supabase Dashboard → Authentication → Third-Party Auth → Add Provider → Firebase and enter Project ID: ielts-premium.`;
    } else {
      dbWarning = `Supabase check warning (${errDetail || 'no details'}). Confirm (1) supabase/ALL_IN_ONE_MIGRATIONS.sql has been run, and (2) Firebase Project ID "ielts-premium" is added under Supabase → Authentication → Third-Party Auth.`;
    }
  }

  let initialJob = null;
  if (jobId && !schemaCheckErr) {
    const { data } = await supabase
      .from('reading_import_jobs')
      .select('id, test_id, test_title, original_text, parsed_data, validation_report, import_status')
      .eq('id', jobId)
      .maybeSingle();
    initialJob = data || null;
  }

  return (
    <div className="space-y-4">
      {dbWarning && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{dbWarning}</span>
        </div>
      )}
      <ReadingImporterClient initialJob={initialJob} />
    </div>
  );
}
