'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Save, Sparkles } from 'lucide-react';
import { parseAnswerKeyText } from '@/lib/parsers/ielts-reading-parser';
import { saveAnswerKeysAction } from '@/lib/actions/reading-import.actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function AnswerKeyManager({ testId, testTitle, questions = [] }) {
  const [pasteText, setPasteText] = useState('');
  const [entries, setEntries] = useState(() =>
    questions.map((q) => ({
      questionId: q.id,
      questionNumber: q.question_number || q.question_order,
      questionText: q.question_text,
      passageTitle: q.passage_title,
      questionType: q.question_type,
      answer: Array.isArray(q.correct_answer)
        ? q.correct_answer.join(', ')
        : q.correct_answer || '',
      explanation: q.explanation || '',
      passageReference: q.passage_reference || '',
    }))
  );
  const [status, setStatus] = useState(null);
  const [isPending, startTransition] = useTransition();

  const handleApplyPastedKeys = () => {
    if (!pasteText.trim()) return;
    const map = parseAnswerKeyText(pasteText);
    let matched = 0;

    setEntries((prev) =>
      prev.map((row) => {
        const hit = map[row.questionNumber];
        if (!hit) return row;
        matched += 1;
        return {
          ...row,
          answer: hit.answer,
          explanation: hit.explanation || row.explanation,
        };
      })
    );

    setStatus({
      type: matched > 0 ? 'success' : 'error',
      message:
        matched > 0
          ? `Matched ${matched} answer(s) by question number. Review carefully, then click "Save Answer Keys".`
          : 'No question numbers matched. Use numbered lines like "1. TRUE" or sequential lines.',
    });
  };

  const updateRow = (idx, field, value) => {
    setEntries((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleSave = () => {
    setStatus(null);
    startTransition(async () => {
      const res = await saveAnswerKeysAction(testId, entries);
      if (!res?.ok) {
        setStatus({ type: 'error', message: res?.error || 'Could not save answer keys.' });
        return;
      }
      setStatus({ type: 'success', message: res.message });
    });
  };

  const filledCount = entries.filter((e) => String(e.answer).trim().length > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Answer Key Manager</h1>
          <p className="text-sm text-muted-foreground">
            {testTitle} · <strong>{filledCount}</strong> / {entries.length} keys configured
          </p>
        </div>
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Answer Keys
        </Button>
      </div>

      {status && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            status.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-danger/30 bg-danger/10 text-danger'
          }`}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {/* Paste Plain-Text Answer Key */}
      <Card className="p-6 space-y-3">
        <Label htmlFor="paste-keys">Quick Paste Plain-Text Answer Key (Optional)</Label>
        <p className="text-xs text-muted-foreground">
          Paste numbered lines (<code>1. TRUE</code>, <code>12-13: A, D</code>) or sequential lines.
          Add optional explanations after <code>|</code>. Never auto-guesses answers.
        </p>
        <Textarea
          id="paste-keys"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={'1. TRUE | Paragraph 1 states...\n2. TRUE\n12-13: A, D'}
          className="min-h-[120px] font-mono text-xs"
        />
        <Button type="button" variant="outline" size="sm" onClick={handleApplyPastedKeys}>
          <Sparkles className="h-3.5 w-3.5" />
          Match Answers to Questions
        </Button>
      </Card>

      {/* Per-Question Answer Table */}
      <div className="space-y-3">
        {entries.map((row, idx) => (
          <Card key={row.questionId} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                  {row.questionNumber}
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{row.passageTitle}</p>
                  <p className="text-sm font-medium text-foreground">{row.questionText}</p>
                </div>
              </div>
              <Badge variant="outline" className="shrink-0 text-[10px]">
                {row.questionType}
              </Badge>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Correct Answer(s)</Label>
                <Input
                  value={row.answer}
                  onChange={(e) => updateRow(idx, 'answer', e.target.value)}
                  placeholder="e.g. TRUE or piano or A, D"
                  className="h-9 text-xs font-semibold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Passage Reference (optional)</Label>
                <Input
                  value={row.passageReference}
                  onChange={(e) => updateRow(idx, 'passageReference', e.target.value)}
                  placeholder="e.g. Paragraph 1, line 4"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Explanation (optional)</Label>
                <Input
                  value={row.explanation}
                  onChange={(e) => updateRow(idx, 'explanation', e.target.value)}
                  placeholder="Why this answer is correct..."
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
