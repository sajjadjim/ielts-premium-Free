'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  Eraser,
  Highlighter,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Send,
  ShieldAlert,
  StickyNote,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  saveReadingResponseAction,
  saveAttemptMetaAction,
  submitReadingAttemptAction,
} from '@/lib/actions/reading.actions';
import { formatTimer, cn } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { ReadingQuestionCard } from '@/components/reading/reading-question-card';

const FONT_SIZE_OPTIONS = [
  { id: 'default', label: 'Default', className: 'text-[15px] leading-7' },
  { id: 'medium', label: 'Medium', className: 'text-[17px] leading-8' },
  { id: 'large', label: 'Large', className: 'text-[20px] leading-9' },
];

// Best-effort selectors for common writing/translation browser extensions in Strict Mode
const EXTENSION_SELECTORS = [
  'grammarly-extension',
  'grammarly-desktop-integration',
  'lt-toolbar',
  'lt-highlighter',
  '#gtx-trans',
  '[data-grammarly-shadow-root]',
  '.immersive-translate-popup',
];

function normalizeHighlightEntry(entry, idx) {
  return {
    id: entry.id || `hl-${idx}-${entry.text?.slice(0, 12) || ''}`,
    text: entry.text || '',
    color: entry.color === 'blue' ? 'blue' : 'yellow',
    note: entry.note || '',
    createdAt: entry.createdAt || null,
  };
}

export function ReadingExamClient({
  test,
  passages,
  questions,
  attempt,
  initialResponses = {},
  initialMode = 'practice',
}) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode === 'strict' ? 'strict' : 'practice');
  const [modeChosen, setModeChosen] = useState(initialMode === 'strict' || initialMode === 'practice');
  const [activePassageIdx, setActivePassageIdx] = useState(0);
  const [responses, setResponses] = useState(initialResponses);
  const [flagged, setFlagged] = useState(
    Array.isArray(attempt.flagged_questions) ? attempt.flagged_questions : []
  );

  // Backwards-compatible highlights map: { [passageId]: [{ id, text, color, note, createdAt }] }
  const [highlights, setHighlights] = useState(() => {
    const raw = attempt.highlights || {};
    const normalized = {};
    for (const [pid, list] of Object.entries(raw)) {
      if (Array.isArray(list)) {
        normalized[pid] = list.map((item, idx) => normalizeHighlightEntry(item, idx));
      }
    }
    return normalized;
  });

  const [fontSize, setFontSize] = useState('default');
  const [splitLayout, setSplitLayout] = useState('balanced'); // 'passage' | 'balanced' | 'questions'
  const [notesPanelOpen, setNotesPanelOpen] = useState(false);
  const [activeNotePopup, setActiveNotePopup] = useState(null); // { id, text, note, color }

  // Floating text-selection popup state
  const [selectionPopup, setSelectionPopup] = useState(null); // { text, top, left, showNoteInput }
  const [noteDraft, setNoteDraft] = useState('');

  // Strict Mode state
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [strictWarning, setStrictWarning] = useState('');
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Practice Mode pause support
  const [isPaused, setIsPaused] = useState(false);
  const [pausedAccumSec, setPausedAccumSec] = useState(0);
  const pauseStartedRef = useRef(null);

  const [focusedOrder, setFocusedOrder] = useState(questions[0]?.question_order || 1);
  const [saveState, setSaveState] = useState('saved');
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const isStrict = mode === 'strict';
  const durationSeconds = (test.duration_minutes || 60) * 60;
  const startedMs = new Date(attempt.started_at).getTime();

  const computeRemaining = useCallback(() => {
    const extraPause =
      isPaused && pauseStartedRef.current
        ? Math.floor((Date.now() - pauseStartedRef.current) / 1000)
        : 0;
    const elapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000) - pausedAccumSec - extraPause);
    return durationSeconds - elapsed; // negative allowed in Practice Mode overtime display
  }, [durationSeconds, startedMs, isPaused, pausedAccumSec]);

  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, computeRemaining()));
  const autoSubmittedRef = useRef(false);
  const saveTimersRef = useRef({});
  const passageArticleRef = useRef(null);
  const examRootRef = useRef(null);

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

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    router.replace(`/dashboard/reading/results/${attempt.id}`);
  }, [attempt.id, router, submitting]);

  // Countdown timer — Strict Mode auto-submits at 00:00 with ZERO extra time
  useEffect(() => {
    const interval = setInterval(() => {
      if (!isStrict && isPaused) return;
      const remaining = computeRemaining();
      setSecondsLeft(remaining);
      if (isStrict && remaining <= 0 && !autoSubmittedRef.current) {
        handleSubmit();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [computeRemaining, handleSubmit, isStrict, isPaused]);

  // Strict Mode guards: fullscreen tracking, tab switching, copy/paste block, extension DOM probe
  useEffect(() => {
    if (!isStrict || !modeChosen) {
      setExtensionDetected(false);
      return undefined;
    }

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitchCount((c) => {
          const next = c + 1;
          setStrictWarning(
            `Strict Exam Mode warning: You left the exam tab (${next} time${next === 1 ? '' : 's'}). Please stay on this screen.`
          );
          return next;
        });
      }
    };

    const handleBlur = () => {
      setStrictWarning(
        'Strict Exam Mode notice: Window focus lost. Keep the exam window active without external tools.'
      );
    };

    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    const detectExtensions = () => {
      const found = EXTENSION_SELECTORS.some((sel) => Boolean(document.querySelector(sel)));
      setExtensionDetected(found);
    };

    detectExtensions();
    const extInterval = setInterval(detectExtensions, 3500);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      clearInterval(extInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isStrict, modeChosen]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await examRootRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore fullscreen permission rejections
    }
  };

  const handlePauseToggle = () => {
    if (isStrict) return;
    if (!isPaused) {
      pauseStartedRef.current = Date.now();
      setIsPaused(true);
    } else {
      const elapsedPause = pauseStartedRef.current
        ? Math.floor((Date.now() - pauseStartedRef.current) / 1000)
        : 0;
      setPausedAccumSec((prev) => prev + elapsedPause);
      pauseStartedRef.current = null;
      setIsPaused(false);
    }
  };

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

  const activePassage = passages[activePassageIdx];

  const persistHighlights = async (updatedMap) => {
    setHighlights(updatedMap);
    setSaveState('saving');
    const res = await saveAttemptMetaAction(attempt.id, { highlights: updatedMap });
    setSaveState(res?.ok ? 'saved' : 'error');
  };

  // Show floating popup right above cursor text selection inside the passage
  const handlePassageMouseUp = () => {
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim();
    if (!selectedText || selectedText.length < 2) {
      return;
    }

    if (
      passageArticleRef.current &&
      selection.anchorNode &&
      !passageArticleRef.current.contains(selection.anchorNode)
    ) {
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      const clampedLeft = Math.min(
        window.innerWidth - 160,
        Math.max(160, rect.left + rect.width / 2)
      );
      const top = Math.max(76, rect.top - 12);

      setSelectionPopup({
        text: selectedText,
        top,
        left: clampedLeft,
        showNoteInput: false,
      });
      setNoteDraft('');
    } catch {
      // Ignore empty range errors
    }
  };

  // Dismiss selection popup when clicking outside
  useEffect(() => {
    const handleOutsideMouseDown = (e) => {
      if (e.target.closest?.('[data-selection-popup]')) return;
      if (e.target.closest?.('[data-note-popover]')) return;
      const sel = window.getSelection();
      if (!sel || !sel.toString().trim()) {
        setSelectionPopup(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, []);

  const addHighlightOrNote = async (color, noteText = '') => {
    if (!activePassage || !selectionPopup?.text) return;

    const existing = Array.isArray(highlights[activePassage.id])
      ? highlights[activePassage.id]
      : [];

    const existingIdx = existing.findIndex((h) => h.text === selectionPopup.text);
    let updatedList;
    if (existingIdx !== -1) {
      updatedList = [...existing];
      updatedList[existingIdx] = {
        ...updatedList[existingIdx],
        color,
        note: noteText.trim() || updatedList[existingIdx].note,
      };
    } else {
      updatedList = [
        ...existing,
        {
          id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: selectionPopup.text,
          color,
          note: noteText.trim(),
          createdAt: new Date().toISOString(),
        },
      ];
    }

    const updatedMap = { ...highlights, [activePassage.id]: updatedList };
    setSelectionPopup(null);
    setNoteDraft('');
    window.getSelection()?.removeAllRanges();
    await persistHighlights(updatedMap);
  };

  const deleteHighlightEntry = async (passageId, entryId) => {
    const existing = highlights[passageId] || [];
    const updatedMap = {
      ...highlights,
      [passageId]: existing.filter((h) => h.id !== entryId),
    };
    if (activeNotePopup?.id === entryId) setActiveNotePopup(null);
    await persistHighlights(updatedMap);
  };

  const updateNoteText = async (passageId, entryId, newNote) => {
    const existing = highlights[passageId] || [];
    const updatedMap = {
      ...highlights,
      [passageId]: existing.map((h) => (h.id === entryId ? { ...h, note: newNote } : h)),
    };
    setActiveNotePopup((prev) => (prev && prev.id === entryId ? { ...prev, note: newNote } : prev));
    await persistHighlights(updatedMap);
  };

  const handleClearHighlights = async () => {
    if (!activePassage) return;
    const updatedMap = { ...highlights, [activePassage.id]: [] };
    setActiveNotePopup(null);
    await persistHighlights(updatedMap);
  };

  const renderHighlightedText = (paragraph, passageId) => {
    const list = highlights[passageId] || [];
    if (list.length === 0) return paragraph;

    let parts = [{ text: paragraph, entry: null }];
    for (const hl of list) {
      if (!hl.text) continue;
      const nextParts = [];
      for (const part of parts) {
        if (part.entry) {
          nextParts.push(part);
          continue;
        }
        const idx = part.text.indexOf(hl.text);
        if (idx === -1) {
          nextParts.push(part);
        } else {
          if (idx > 0) nextParts.push({ text: part.text.slice(0, idx), entry: null });
          nextParts.push({ text: hl.text, entry: hl });
          if (idx + hl.text.length < part.text.length) {
            nextParts.push({ text: part.text.slice(idx + hl.text.length), entry: null });
          }
        }
      }
      parts = nextParts;
    }

    return parts.map((p, i) => {
      if (!p.entry) return <span key={i}>{p.text}</span>;
      return (
        <mark
          key={`${p.entry.id}-${i}`}
          onClick={() => {
            if (p.entry.note) {
              setActiveNotePopup({ passageId, ...p.entry });
            }
          }}
          title={p.entry.note ? `Note: ${p.entry.note} (click to edit)` : 'Highlighted text'}
          className={cn(
            'cursor-pointer transition',
            p.entry.color === 'blue' ? 'passage-highlight-blue' : 'passage-highlight-yellow',
            p.entry.note && 'underline decoration-dotted decoration-2 underline-offset-4'
          )}
        >
          {p.text}
          {p.entry.note && (
            <StickyNote
              className="ml-0.5 inline h-3 w-3 align-text-top text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
          )}
        </mark>
      );
    });
  };

  const passageQuestions = activePassage
    ? questions.filter((q) => q.passage_id === activePassage.id)
    : [];

  const activeFontClass =
    FONT_SIZE_OPTIONS.find((o) => o.id === fontSize)?.className || FONT_SIZE_OPTIONS[0].className;

  const activePassageHighlights = activePassage ? highlights[activePassage.id] || [] : [];
  const activePassageNotes = activePassageHighlights.filter((h) => h.note && h.note.trim());

  const answeredCount = questions.filter(
    (q) => String(responses[q.id] ?? '').trim().length > 0
  ).length;
  const isLowTime = secondsLeft > 0 && secondsLeft <= 300;
  const isOvertime = !isStrict && secondsLeft < 0;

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

  // Strict Mode clipboard / context menu guards (best-effort browser protection)
  const strictContainerProps = isStrict
    ? {
        spellCheck: false,
        autoCorrect: 'off',
        autoCapitalize: 'off',
        'data-gramm': 'false',
        'data-gramm_editor': 'false',
        'data-enable-grammarly': 'false',
        'data-lt-active': 'false',
        onContextMenu: (e) => {
          // Allow right-click only if needed? In strict mode block copy menus cleanly
          e.preventDefault();
          setStrictWarning('Context menu is disabled in Strict Exam Mode.');
        },
        onCopy: (e) => {
          e.preventDefault();
          setStrictWarning('Copying text is disabled in Strict Exam Mode.');
        },
        onCut: (e) => {
          e.preventDefault();
        },
        onPaste: (e) => {
          if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();
          }
        },
      }
    : {};

  return (
    <div
      ref={examRootRef}
      {...strictContainerProps}
      className="flex flex-col h-screen w-full overflow-hidden bg-background"
    >
      {/* Top Exam Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard/reading"
            title="Exit exam view (progress is autosaved)"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </Link>
          <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-sm font-bold sm:text-base">{test.title}</h1>
            <Badge variant={isStrict ? 'danger' : 'success'} className="text-[10px]">
              {isStrict ? 'Strict Exam Mode' : 'Practice Mode'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {answeredCount} / {questions.length} answered ·{' '}
            {saveState === 'saving' ? (
              <span className="text-primary">Saving...</span>
            ) : saveState === 'error' ? (
              <span className="text-danger">Save failed</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3" /> Autosaved
              </span>
            )}
            {isStrict && tabSwitchCount > 0 && (
              <span className="ml-2 text-danger font-medium">
                · Tab switches: {tabSwitchCount}
              </span>
            )}
          </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Mode Switch (allowed only before leaving or switching to Strict) */}
          <select
            aria-label="Exam mode"
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value;
              setMode(nextMode);
              setModeChosen(true);
              setStrictWarning('');
              if (nextMode === 'strict') {
                setIsPaused(false);
              }
            }}
            className="h-8 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground"
          >
            <option value="practice">Practice Mode (Extensions OK)</option>
            <option value="strict">Strict Mode (Auto-submit)</option>
          </select>

          {!isStrict && (
            <Button variant="outline" size="sm" onClick={handlePauseToggle}>
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {isPaused ? 'Resume' : 'Pause'}
            </Button>
          )}

          {/* Split pane width toggle for desktop */}
          <div
            className="hidden lg:inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
            role="group"
            aria-label="Panel width layout"
          >
            <Columns2 className="mx-1.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            {[
              { id: 'passage', label: 'Passage+' },
              { id: 'balanced', label: '50/50' },
              { id: 'questions', label: 'Questions+' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSplitLayout(opt.id)}
                className={cn(
                  'rounded-md px-2 py-1 text-[11px] font-medium transition',
                  splitLayout === opt.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isStrict && (
            <Button
              variant="outline"
              size="sm"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
          )}

          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-bold',
              isStrict && isLowTime
                ? 'border-danger/40 bg-danger/10 text-danger animate-pulse'
                : isOvertime
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-border bg-muted/60 text-foreground'
            )}
          >
            <Clock className="h-4 w-4" />
            {isOvertime ? `+${formatTimer(Math.abs(secondsLeft))}` : formatTimer(secondsLeft)}
          </div>

          <Button onClick={() => setConfirmOpen(true)} disabled={submitting} size="sm">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Submit test
          </Button>
        </div>
      </div>

      {/* Strict Mode Extension / Integrity Warning */}
      {isStrict && (extensionDetected || strictWarning) && (
        <div className="flex items-start justify-between gap-3 border-b border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger sm:px-6">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {extensionDetected
                ? 'Browser extension overlay detected. Strict Exam Mode does not support browser extensions — please disable grammar/translator extensions or switch to Practice Mode. (Web apps cannot uninstall extensions automatically.)'
                : strictWarning}
            </span>
          </div>
          {!extensionDetected && (
            <button
              type="button"
              onClick={() => setStrictWarning('')}
              className="shrink-0 rounded p-0.5 hover:bg-danger/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {submitError && (
        <div className="bg-danger/10 border-b border-danger/30 px-4 py-2 text-xs text-danger">
          {submitError}
        </div>
      )}

      {/* Split-Screen Workspace */}
      <div
        className={cn(
          'grid flex-1 min-h-0',
          splitLayout === 'passage'
            ? 'lg:grid-cols-[1.4fr_0.9fr]'
            : splitLayout === 'questions'
              ? 'lg:grid-cols-[0.85fr_1.35fr]'
              : 'lg:grid-cols-2'
        )}
      >
        {/* LEFT: Reading Passage */}
        <div className="flex flex-col min-h-0 border-b border-border lg:border-b-0 lg:border-r bg-card relative">
          {/* Passage Toolbar: Tabs + Font Size + Notes + Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {passages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePassageIdx(idx);
                    setSelectionPopup(null);
                    setActiveNotePopup(null);
                  }}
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

            <div className="flex flex-wrap items-center gap-2">
              {/* Font Size Selector: Default / Medium / Large */}
              <div
                className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
                role="group"
                aria-label="Passage font size"
              >
                <Type className="mx-1.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {FONT_SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFontSize(opt.id)}
                    className={cn(
                      'rounded-md px-2 py-1 text-[11px] font-medium transition',
                      fontSize === opt.id
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Notes Drawer Button */}
              <button
                type="button"
                onClick={() => setNotesPanelOpen((o) => !o)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                  notesPanelOpen
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <StickyNote className="h-3.5 w-3.5" />
                Notes ({activePassageNotes.length})
              </button>

              {activePassageHighlights.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearHighlights}
                  title="Clear highlights and notes in this passage"
                  className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Eraser className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Subtle tip */}
          <div className="border-b border-border/60 bg-muted/30 px-4 py-1.5 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
            <span>
              Select any text in the passage to open the <strong>Highlight &amp; Note</strong> popup.
            </span>
            {isStrict && (
              <span className="font-medium text-danger shrink-0">
                No extra time · Auto-submits at 00:00
              </span>
            )}
          </div>

          {/* Optional Slide-Down Notes Panel */}
          {notesPanelOpen && activePassage && (
            <div className="max-h-56 overflow-y-auto border-b border-border bg-amber-50/60 dark:bg-amber-950/20 px-5 py-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-foreground">
                  Passage {activePassage.passage_order} Notes ({activePassageNotes.length})
                </p>
                <button
                  type="button"
                  onClick={() => setNotesPanelOpen(false)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Close
                </button>
              </div>
              {activePassageNotes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No notes yet. Highlight any phrase in the passage and click <strong>Note</strong>.
                </p>
              ) : (
                activePassageNotes.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-amber-500/25 bg-card p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="italic text-muted-foreground line-clamp-2">
                        &ldquo;{item.text}&rdquo;
                      </p>
                      <button
                        type="button"
                        onClick={() => deleteHighlightEntry(activePassage.id, item.id)}
                        className="text-danger hover:bg-danger/10 rounded p-1 shrink-0"
                        title="Delete note"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="font-medium text-foreground">{item.note}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Passage Reading Area */}
          <div
            onMouseUp={handlePassageMouseUp}
            className="custom-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-7"
          >
            {activePassage ? (
              <article ref={passageArticleRef} className="mx-auto max-w-2xl space-y-4">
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
                <div className={cn('space-y-4 text-foreground/95 transition-all', activeFontClass)}>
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
        <div
          className={cn(
            'custom-scrollbar overflow-y-auto bg-background px-4 py-5 sm:px-6 space-y-4',
            isStrict && 'select-none'
          )}
        >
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
                strictMode={isStrict}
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

      {/* Floating Text-Selection Popup (Highlight Yellow / Blue / Take Note) */}
      {selectionPopup && (
        <div
          data-selection-popup
          style={{
            position: 'fixed',
            top: `${selectionPopup.top}px`,
            left: `${selectionPopup.left}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="z-50 w-max max-w-[300px] rounded-2xl border border-border bg-card p-2 shadow-elevated"
        >
          {!selectionPopup.showNoteInput ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => addHighlightOrNote('yellow')}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-yellow-200/60 dark:hover:bg-yellow-500/25 transition"
              >
                <Highlighter className="h-3.5 w-3.5 text-yellow-600" />
                Yellow
              </button>
              <button
                type="button"
                onClick={() => addHighlightOrNote('blue')}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-blue-200/60 dark:hover:bg-blue-500/25 transition"
              >
                <Highlighter className="h-3.5 w-3.5 text-blue-600" />
                Blue
              </button>
              <div className="h-4 w-px bg-border mx-0.5" />
              <button
                type="button"
                onClick={() =>
                  setSelectionPopup((prev) => ({ ...prev, showNoteInput: true }))
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition"
              >
                <StickyNote className="h-3.5 w-3.5" />
                Add Note
              </button>
              <button
                type="button"
                onClick={() => setSelectionPopup(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                aria-label="Close popup"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="w-[260px] space-y-2 p-1">
              <p className="text-[11px] italic text-muted-foreground line-clamp-2">
                &ldquo;{selectionPopup.text}&rdquo;
              </p>
              <Input
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && noteDraft.trim()) {
                    addHighlightOrNote('yellow', noteDraft);
                  }
                }}
                placeholder="Write a quick note..."
                className="h-8 text-xs"
              />
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => setSelectionPopup(null)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  disabled={!noteDraft.trim()}
                  onClick={() => addHighlightOrNote('yellow', noteDraft)}
                >
                  Save Note
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Existing Note View / Edit Modal */}
      {activeNotePopup && (
        <div
          data-note-popover
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
        >
          <Card className="w-full max-w-md p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-base font-semibold">Passage Note</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveNotePopup(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs italic text-muted-foreground">
              &ldquo;{activeNotePopup.text}&rdquo;
            </p>
            <Textarea
              value={activeNotePopup.note}
              onChange={(e) =>
                setActiveNotePopup((prev) => ({ ...prev, note: e.target.value }))
              }
              className="min-h-[90px] text-sm"
            />
            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger/10"
                onClick={() =>
                  deleteHighlightEntry(activeNotePopup.passageId, activeNotePopup.id)
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setActiveNotePopup(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    await updateNoteText(
                      activeNotePopup.passageId,
                      activeNotePopup.id,
                      activeNotePopup.note
                    );
                    setActiveNotePopup(null);
                  }}
                >
                  Save Note
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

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
