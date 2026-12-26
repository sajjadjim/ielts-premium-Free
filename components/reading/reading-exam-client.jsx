'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Highlighter,
  Loader2,
  Send,
} from 'lucide-react';
import {
  saveReadingResponseAction,
  saveAttemptMetaAction,
  submitReadingAttemptAction,
} from '@/lib/actions/reading.actions';
import { formatTimer, cn } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ReadingQuestionCard } from '@/components/reading/reading-question-card';

export function ReadingExamClient({
  test,
  passages,
  questions,
  attempt,
  initialResponses = {},
}) {
  const router = useRouter();
  const [activePassageIdx, setActivePassageIdx] = useState(0);
  const [responses, setResponses] = useState(initialResponses);
  const [flagged, setFlagged] = useState(
    Array.isArray(attempt.flagged_questions) ? attempt.flagged_questions : []
  );
  const [highlights, setHighlights] = useState(attempt.highlights || {});
  const [focusedOrder, setFocusedOrder] = useState(questions[0]?.question_order || 1);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'error'
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Server-anchored countdown timer (refresh-safe!)
  const durationSeconds = (test.duration_minutes || 60) * 60;
  const startedMs = new Date(attempt.started_at).getTime();
  const computeRemaining = useCallback(() => {
    const elapsed = Math.floor((Date.now() - startedMs) / 1000);
    return Math.max(0, durationSeconds - elapsed);
  }, [durationSeconds, startedMs]);

  const [secondsLeft, setSecondsLeft] = useState(computeRemaining);
  const autoSubmittedRef = useRef(false);
  const saveTimersRef = useRef({});
  const passageContainerRef = useRef(null);

  const handleSubmit = useCallback(async () => {
    if (submitting || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setSubmitting(true);
    setSubmitError('');

    const res = await submitReadingAttemptAction(attempt.id);
    if (!res?.ok) {
      autoSubmittedRef.current = false;
      setSubmitting(false);
      setSubmitError(res?.error || 'Could not submit test. Please try again.');
      return;
    }

    router.replace(`/dashboard/reading/results/${attempt.id}`);
  }, [attempt.id, router, submitting]);

  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = computeRemaining();
      setSecondsLeft(remaining);
      if (remaining === 0 && !autoSubmittedRef.current) {
        handleSubmit();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [computeRemaining, handleSubmit]);

  const handleAnswerChange = (questionId, value) => {
    setResponses((prev) => ({ ...prev, [questionId]: value }));
    setSaveState('saving');

    if (saveTimersRef.current[questionId]) {
      clearTimeout(saveTimersRef.current[questionId]);
    }
    saveTimersRef.current[questionId] = setTimeout(async () => {
      const res = await saveReadingResponseAction(attempt.id, questionId, value);
      setSaveState(res?.ok ? 'saved' : 'error');
    }, 450);
  };

  const handleToggleFlag = async (questionId) => {
    const next = flagged.includes(questionId)
      ? flagged.filter((id) => id !== questionId)
      : [...flagged, questionId];
    setFlagged(next);
    setSaveState('saving');
    const res = await saveAttemptMetaAction(attempt.id, { flaggedQuestions: next });
    setSaveState(res?.ok ? 'saved' : 'error');
  };

  // Highlight selected text inside the active passage
  const activePassage = passages[activePassageIdx];
  const handleHighlight = async (color) => {
    if (!activePassage) return;
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim();
    if (!selectedText || selectedText.length < 2) return;

    const existing = Array.isArray(highlights[activePassage.id])
      ? highlights[activePassage.id]
      : [];
    if (existing.some((h) => h.text === selectedText && h.color === color)) {
      selection.removeAllRanges();
      return;
    }

    const updatedList = [...existing, { text: selectedText, color }];
    const updatedMap = { ...highlights, [activePassage.id]: updatedList };
    setHighlights(updatedMap);
    selection.removeAllRanges();
    setSaveState('saving');
    const res = await saveAttemptMetaAction(attempt.id, { highlights: updatedMap });
    setSaveState(res?.ok ? 'saved' : 'error');
  };

  const handleClearHighlights = async () => {
    if (!activePassage) return;
    const updatedMap = { ...highlights, [activePassage.id]: [] };
    setHighlights(updatedMap);
    setSaveState('saving');
    const res = await saveAttemptMetaAction(attempt.id, { highlights: updatedMap });
    setSaveState(res?.ok ? 'saved' : 'error');
  };

  const renderHighlightedText = (paragraph, passageId) => {
    const list = highlights[passageId] || [];
    if (list.length === 0) return paragraph;

    // Split text safely without dangerouslySetInnerHTML
    let parts = [{ text: paragraph, color: null }];
    for (const hl of list) {
      if (!hl.text) continue;
      const nextParts = [];
      for (const part of parts) {
        if (part.color) {
          nextParts.push(part);
          continue;
        }
        const idx = part.text.indexOf(hl.text);
        if (idx === -1) {
          nextParts.push(part);
        } else {
          if (idx > 0) nextParts.push({ text: part.text.slice(0, idx), color: null });
          nextParts.push({ text: hl.text, color: hl.color });
          if (idx + hl.text.length < part.text.length) {
            nextParts.push({ text: part.text.slice(idx + hl.text.length), color: null });
          }
        }
      }
      parts = nextParts;
    }

    return parts.map((p, i) =>
      p.color ? (
        <mark
          key={i}
          className={
            p.color === 'blue' ? 'passage-highlight-blue' : 'passage-highlight-yellow'
          }
        >
          {p.text}
        </mark>
      ) : (
        <span key={i}>{p.text}</span>
      )
    );
  };

  const passageQuestions = activePassage
    ? questions.filter((q) => q.passage_id === activePassage.id)
    : [];

  const answeredCount = questions.filter(
    (q) => String(responses[q.id] ?? '').trim().length > 0
  ).length;
  const isLowTime = secondsLeft <= 300;

  const jumpToQuestion = (q) => {
    const targetPassageIdx = passages.findIndex((p) => p.id === q.passage_id);
    if (targetPassageIdx !== -1 && targetPassageIdx !== activePassageIdx) {
      setActivePassageIdx(targetPassageIdx);
      setTimeout(() => {
        document.getElementById(`question-${q.question_order}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
    } else {
      document.getElementById(`question-${q.question_order}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
    setFocusedOrder(q.question_order);
  };

  const currentIdx = questions.findIndex((q) => q.question_order === focusedOrder);

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] min-h-[600px] -mx-4 -my-6 sm:-mx-6 lg:-mx-8">
      {/* Top Exam Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h1 className="truncate font-display text-sm font-bold sm:text-base">{test.title}</h1>
          <p className="text-xs text-muted-foreground">
            {answeredCount} / {questions.length} answered ·{' '}
            {saveState === 'saving' ? (
              <span className="text-primary">Saving...</span>
            ) : saveState === 'error' ? (
              <span className="text-danger">Save failed (retrying on next edit)</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3" /> Autosaved
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold',
              isLowTime
                ? 'border-danger/40 bg-danger/10 text-danger animate-pulse'
                : 'border-border bg-muted/60 text-foreground'
            )}
          >
            <Clock className="h-4 w-4" />
            {formatTimer(secondsLeft)}
          </div>
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            size="sm"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Submit test
          </Button>
        </div>
      </div>

      {submitError && (
        <div className="bg-danger/10 border-b border-danger/30 px-4 py-2 text-xs text-danger">
          {submitError}
        </div>
      )}

      {/* Split-Screen Workspace */}
      <div className="grid flex-1 min-h-0 lg:grid-cols-2">
        {/* LEFT: Reading Passage */}
        <div className="flex flex-col min-h-0 border-b border-border lg:border-b-0 lg:border-r bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {passages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePassageIdx(idx)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition',
                    idx === activePassageIdx
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  )}
                >
                  Passage {p.passage_order}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleHighlight('yellow')}
                title="Select text then highlight yellow"
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-yellow-200/50 dark:hover:bg-yellow-500/20"
              >
                <Highlighter className="h-3 w-3 text-yellow-600" />
                Yellow
              </button>
              <button
                type="button"
                onClick={() => handleHighlight('blue')}
                title="Select text then highlight blue"
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-blue-200/50 dark:hover:bg-blue-500/20"
              >
                <Highlighter className="h-3 w-3 text-blue-600" />
                Blue
              </button>
              <button
                type="button"
                onClick={handleClearHighlights}
                title="Clear highlights in this passage"
                className="rounded-lg border border-border p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={passageContainerRef}
            className="custom-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-7"
          >
            {activePassage ? (
              <article className="mx-auto max-w-2xl space-y-4">
                <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
                  {activePassage.title}
                </h2>
                {activePassage.subtitle && (
                  <p className="text-sm italic text-muted-foreground">{activePassage.subtitle}</p>
                )}
                {activePassage.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activePassage.image_url}
                    alt={activePassage.title}
                    className="w-full rounded-xl border border-border"
                  />
                )}
                <div className="space-y-4 text-[15px] leading-7 text-foreground/95">
                  {activePassage.content
                    .split(/\n\s*\n/)
                    .filter(Boolean)
                    .map((para, i) => (
                      <p key={i} className="whitespace-pre-line">
                        {renderHighlightedText(para.trim(), activePassage.id)}
                      </p>
                    ))}
                </div>
              </article>
            ) : (
              <p className="text-sm text-muted-foreground">No passages found in this test.</p>
            )}
          </div>
        </div>

        {/* RIGHT: Questions */}
        <div className="custom-scrollbar overflow-y-auto bg-background px-4 py-5 sm:px-6 space-y-4">
          {passageQuestions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No questions attached to this passage yet.
            </p>
          ) : (
            passageQuestions.map((q) => (
              <ReadingQuestionCard
                key={q.id}
                question={q}
                value={responses[q.id] ?? ''}
                isFlagged={flagged.includes(q.id)}
                isFocused={focusedOrder === q.question_order}
                onChange={handleAnswerChange}
                onToggleFlag={handleToggleFlag}
              />
            ))
          )}
        </div>
      </div>

      {/* Bottom Question Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={currentIdx <= 0}
            onClick={() => currentIdx > 0 && jumpToQuestion(questions[currentIdx - 1])}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={currentIdx >= questions.length - 1}
            onClick={() =>
              currentIdx < questions.length - 1 && jumpToQuestion(questions[currentIdx + 1])
            }
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="custom-scrollbar flex flex-1 items-center gap-1 overflow-x-auto py-0.5 max-w-full">
          {questions.map((q) => {
            const isAnswered = String(responses[q.id] ?? '').trim().length > 0;
            const isFlagged = flagged.includes(q.id);
            const isActive = q.question_order === focusedOrder;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => jumpToQuestion(q)}
                title={`Question ${q.question_order}${isFlagged ? ' (flagged)' : isAnswered ? ' (answered)' : ''}`}
                className={cn(
                  'h-7 min-w-[1.75rem] rounded-lg px-1.5 text-[11px] font-semibold transition border shrink-0',
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground'
                    : isFlagged
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : isAnswered
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'
                )}
              >
                {q.question_order}
              </button>
            );
          })}
        </div>
      </div>

      {/* Confirm Submit Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold">Submit Reading Test?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  You have answered <strong>{answeredCount}</strong> of{' '}
                  <strong>{questions.length}</strong> questions. Once submitted, your answers will
                  be scored and locked.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
                Keep reviewing
              </Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm &amp; submit
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
