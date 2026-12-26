import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { getReadingTestForExam } from '@/lib/services/reading.service';
import { startOrResumeAttemptAction } from '@/lib/actions/reading.actions';
import { Card } from '@/components/ui/card';
import { ReadingExamClient } from '@/components/reading/reading-exam-client';

export const metadata = {
  title: 'Reading Exam',
};

export default async function ReadingExamPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const initialMode = query?.mode === 'strict' ? 'strict' : 'practice';
  const { supabase } = await requireUser();
  const examData = await getReadingTestForExam(supabase, id);

  if (!examData) {
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard/reading"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Reading
        </Link>
        <Card className="p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-muted-foreground mb-3" />
          <h1 className="font-display text-lg font-semibold">Reading test not found</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            This test may be unpublished or removed by the administrator.
          </p>
        </Card>
      </div>
    );
  }

  const attemptRes = await startOrResumeAttemptAction(id);
  if (!attemptRes?.ok) {
    return (
      <Card className="p-8 text-center">
        <h1 className="font-display text-lg font-semibold">Could not start test</h1>
        <p className="mt-1 text-sm text-muted-foreground">{attemptRes?.error}</p>
      </Card>
    );
  }

  return (
    <ReadingExamClient
      test={examData.test}
      passages={examData.passages}
      questions={examData.questions}
      attempt={attemptRes.attempt}
      initialResponses={attemptRes.responses}
      initialMode={initialMode}
    />
  );
}
