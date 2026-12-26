import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { READING_QUESTION_TYPES } from '@/lib/constants/platform';
import { formatTimer } from '@/lib/utils/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const metadata = {
  title: 'Reading Test Results',
};

const TYPE_LABELS = Object.fromEntries(READING_QUESTION_TYPES.map((t) => [t.id, t.label]));

export default async function ReadingResultsPage({ params }) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const { data: review, error } = await supabase.rpc('get_reading_attempt_review', {
    p_attempt_id: id,
  });

  if (error || !review?.attempt) {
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
          <h1 className="font-display text-lg font-semibold">Results unavailable</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {error?.message || 'This attempt could not be loaded or has not been submitted yet.'}
          </p>
        </Card>
      </div>
    );
  }

  const { attempt, questions = [] } = review;
  const { data: testRow } = await supabase
    .from('reading_tests')
    .select('title, total_questions')
    .eq('id', attempt.test_id)
    .maybeSingle();

  // Breakdown by question type
  const breakdownMap = {};
  for (const q of questions) {
    if (!breakdownMap[q.question_type]) {
      breakdownMap[q.question_type] = { type: q.question_type, total: 0, correct: 0 };
    }
    breakdownMap[q.question_type].total += 1;
    if (q.is_correct === true) breakdownMap[q.question_type].correct += 1;
  }
  const breakdown = Object.values(breakdownMap);
  const totalQuestions = questions.length || testRow?.total_questions || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/reading"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Reading dashboard
        </Link>
        <Link
          href={`/dashboard/reading/test/${attempt.test_id}`}
          className="inline-flex h-9 items-center rounded-xl border border-border bg-card px-4 text-xs font-semibold hover:bg-muted"
        >
          Retake test
        </Link>
      </div>

      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          {testRow?.title || 'Reading Test Results'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Completed in {formatTimer(attempt.duration_seconds)} · Band scores are practice estimates,
          not official IELTS results.
        </p>
      </div>

      {/* Score Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Card className="p-5 bg-gradient-to-br from-blue-600 to-violet-600 text-white border-0 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-blue-100">Estimated Band</p>
          <p className="mt-2 font-display text-4xl font-extrabold">
            {attempt.estimated_band !== null && attempt.estimated_band !== undefined
              ? Number(attempt.estimated_band).toFixed(1)
              : 'Pending'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Raw Score</p>
          <p className="mt-2 font-display text-3xl font-bold">
            {attempt.raw_score}
            <span className="text-base font-medium text-muted-foreground">/{totalQuestions}</span>
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Correct</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {attempt.correct_answers}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Incorrect</p>
          <p className="mt-2 font-display text-3xl font-bold text-rose-600 dark:text-rose-400">
            {attempt.incorrect_answers}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground">Unanswered</p>
          <p className="mt-2 font-display text-3xl font-bold text-muted-foreground">
            {attempt.unanswered}
          </p>
        </Card>
      </div>

      {/* Breakdown by Question Type */}
      {breakdown.length > 0 && (
        <Card className="p-6">
          <h2 className="font-display text-base font-semibold mb-4">
            Performance by Question Type
          </h2>
          <div className="space-y-3">
            {breakdown.map((item) => {
              const pct = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
              return (
                <div key={item.type} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {TYPE_LABELS[item.type] || item.type}
                    </span>
                    <span className="text-muted-foreground">
                      {item.correct} / {item.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Question-by-Question Review */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Question-by-Question Review</h2>
        <div className="space-y-3">
          {questions.map((q) => {
            const hasUserAnswer =
              q.user_answer !== null &&
              q.user_answer !== undefined &&
              String(q.user_answer).trim().length > 0;
            const correctDisplay = Array.isArray(q.correct_answer)
              ? q.correct_answer.join(' / ')
              : q.correct_answer ?? null;

            return (
              <Card key={q.question_id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold">
                      {q.question_order}
                    </span>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {q.passage_title} · {TYPE_LABELS[q.question_type] || q.question_type}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {q.question_text}
                      </p>
                    </div>
                  </div>

                  {q.is_correct === true ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Correct
                    </Badge>
                  ) : !hasUserAnswer ? (
                    <Badge variant="outline">
                      <MinusCircle className="h-3.5 w-3.5" />
                      Unanswered
                    </Badge>
                  ) : q.is_correct === false ? (
                    <Badge variant="danger">
                      <XCircle className="h-3.5 w-3.5" />
                      Incorrect
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Key not set
                    </Badge>
                  )}
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-2 rounded-xl bg-muted/50 p-3.5">
                  <div>
                    <p className="text-muted-foreground font-medium">Your Answer</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {hasUserAnswer ? String(q.user_answer) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground font-medium">Correct Answer</p>
                    <p className="mt-0.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      {correctDisplay || 'Not configured by admin yet'}
                    </p>
                  </div>
                </div>

                {(q.explanation || q.passage_reference) && (
                  <div className="rounded-xl border border-primary/15 bg-primary/5 p-3.5 text-xs space-y-1">
                    {q.explanation && (
                      <p className="text-foreground leading-relaxed">
                        <strong className="text-primary">Explanation:</strong> {q.explanation}
                      </p>
                    )}
                    {q.passage_reference && (
                      <p className="text-muted-foreground">
                        <strong>Passage reference:</strong> {q.passage_reference}
                      </p>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
