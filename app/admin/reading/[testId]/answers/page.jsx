import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { requireAdmin } from '@/lib/services/auth.service';
import { AnswerKeyManager } from '@/components/admin/answer-key-manager';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'Answer Key Manager',
};

export default async function AnswerKeyPage({ params }) {
  const { testId } = await params;
  const { supabase } = await requireAdmin();

  const { data: test } = await supabase
    .from('reading_tests')
    .select('id, title')
    .eq('id', testId)
    .maybeSingle();

  if (!test) {
    return (
      <Card className="p-10 text-center">
        <h1 className="font-display text-lg font-semibold">Reading test not found</h1>
      </Card>
    );
  }

  const { data: passages } = await supabase
    .from('reading_passages')
    .select('id, title, passage_order')
    .eq('test_id', testId)
    .order('passage_order', { ascending: true });

  const passageMap = Object.fromEntries((passages || []).map((p) => [p.id, p.title]));
  const passageIds = (passages || []).map((p) => p.id);

  let questions = [];
  if (passageIds.length > 0) {
    const { data: qRows } = await supabase
      .from('reading_questions')
      .select('id, passage_id, question_number, question_order, question_type, question_text')
      .in('passage_id', passageIds)
      .order('question_order', { ascending: true });

    const qIds = (qRows || []).map((q) => q.id);
    const { data: keyRows } =
      qIds.length > 0
        ? await supabase
            .from('reading_answer_keys')
            .select('question_id, correct_answer, explanation, passage_reference')
            .in('question_id', qIds)
        : { data: [] };

    const keyMap = Object.fromEntries((keyRows || []).map((k) => [k.question_id, k]));

    questions = (qRows || []).map((q) => ({
      ...q,
      passage_title: passageMap[q.passage_id] || 'Passage',
      correct_answer: keyMap[q.id]?.correct_answer ?? '',
      explanation: keyMap[q.id]?.explanation ?? '',
      passage_reference: keyMap[q.id]?.passage_reference ?? '',
    }));
  }

  return (
    <div className="space-y-4">
      <Link
        href="/admin/reading"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Reading Tests
      </Link>
      <AnswerKeyManager testId={test.id} testTitle={test.title} questions={questions} />
    </div>
  );
}
