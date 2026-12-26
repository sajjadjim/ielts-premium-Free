'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eraser,
  FileText,
  KeyRound,
  Loader2,
  Plus,
  Rocket,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  IMPORT_QUESTION_TYPES,
  validateParsedReadingTest,
} from '@/lib/parsers/ielts-reading-parser';
import {
  analyzeReadingTextAction,
  saveReadingImportDraftAction,
  publishReadingTestAction,
} from '@/lib/actions/reading-import.actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/format';

export function ReadingImporterClient({ initialJob = null }) {
  const [title, setTitle] = useState(initialJob?.test_title || '');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [testType, setTestType] = useState('academic');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [rawText, setRawText] = useState(initialJob?.original_text || '');

  const [parsed, setParsed] = useState(initialJob?.parsed_data || null);
  const [validation, setValidation] = useState(initialJob?.validation_report || null);
  const [activeTab, setActiveTab] = useState('overview');

  const [jobId, setJobId] = useState(initialJob?.id || null);
  const [testId, setTestId] = useState(initialJob?.test_id || null);
  const [practiceOnly, setPracticeOnly] = useState(false);

  const [status, setStatus] = useState(null); // { type: 'success'|'error'|'warning', message }
  const [isPending, startTransition] = useTransition();

  const applyParsedUpdate = (nextParsed) => {
    setParsed(nextParsed);
    setValidation(validateParsedReadingTest(nextParsed));
  };

  const handleAnalyze = () => {
    setStatus(null);
    if (!rawText.trim()) {
      setStatus({ type: 'error', message: 'Please paste your IELTS Reading test text first.' });
      return;
    }

    startTransition(async () => {
      const res = await analyzeReadingTextAction(rawText, title);
      if (!res?.ok) {
        setStatus({ type: 'error', message: res?.error || 'Failed to parse text.' });
        return;
      }
      setParsed(res.parsed);
      setValidation(res.validationReport);
      if (!title.trim() && res.parsed.testTitle) {
        setTitle(res.parsed.testTitle);
      }
      setActiveTab('overview');
      setStatus({
        type: res.validationReport.isValid ? 'success' : 'warning',
        message: `Parsed ${res.validationReport.summary.passagesCount} passage(s), ${res.validationReport.summary.questionGroupsCount} question group(s), and ${res.validationReport.summary.questionsCount} question(s). Review before saving.`,
      });
    });
  };

  const handleClear = () => {
    setRawText('');
    setParsed(null);
    setValidation(null);
    setJobId(null);
    setTestId(null);
    setStatus(null);
    setActiveTab('overview');
  };

  const handleSaveDraft = () => {
    setStatus(null);
    if (!parsed) {
      setStatus({ type: 'error', message: 'Click "Analyze & Parse Test" before saving.' });
      return;
    }
    const finalTitle = title.trim() || parsed.testTitle || 'IELTS Reading Practice Test';

    startTransition(async () => {
      const res = await saveReadingImportDraftAction({
        jobId,
        testId,
        title: finalTitle,
        description,
        difficulty,
        testType,
        durationMinutes: Number(durationMinutes) || 60,
        originalText: rawText,
        parsedData: { ...parsed, testTitle: finalTitle },
      });

      if (!res?.ok) {
        setStatus({ type: 'error', message: res?.error || 'Could not save draft.' });
        return;
      }

      setJobId(res.jobId);
      setTestId(res.testId);
      setValidation(res.validationReport);
      setStatus({
        type: 'success',
        message: 'Saved as unpublished draft in Supabase! Review Answer Keys or click "Publish Reading Test" when ready.',
      });
    });
  };

  const handlePublish = () => {
    if (!testId) {
      setStatus({ type: 'error', message: 'Save the parsed test as a draft first before publishing.' });
      return;
    }
    setStatus(null);

    startTransition(async () => {
      const res = await publishReadingTestAction(testId, { practiceOnly });
      if (!res?.ok) {
        setStatus({
          type: res?.needsConfirmation ? 'warning' : 'error',
          message: res?.error || 'Could not publish test.',
        });
        return;
      }
      setStatus({ type: 'success', message: res.message });
    });
  };

  // --- Inline Editing Helpers ---
  const updatePassageField = (pIdx, field, value) => {
    const next = structuredClone(parsed);
    next.passages[pIdx][field] = value;
    applyParsedUpdate(next);
  };

  const movePassage = (pIdx, dir) => {
    const target = pIdx + dir;
    if (target < 0 || target >= parsed.passages.length) return;
    const next = structuredClone(parsed);
    [next.passages[pIdx], next.passages[target]] = [next.passages[target], next.passages[pIdx]];
    next.passages.forEach((p, idx) => {
      p.passageNumber = idx + 1;
    });
    applyParsedUpdate(next);
  };

  const updateGroupField = (pIdx, gIdx, field, value) => {
    const next = structuredClone(parsed);
    next.passages[pIdx].questionGroups[gIdx][field] = value;
    applyParsedUpdate(next);
  };

  const updateQuestionField = (pIdx, gIdx, qIdx, field, value) => {
    const next = structuredClone(parsed);
    next.passages[pIdx].questionGroups[gIdx].items[qIdx][field] = value;
    applyParsedUpdate(next);
  };

  const addQuestionToGroup = (pIdx, gIdx) => {
    const next = structuredClone(parsed);
    const group = next.passages[pIdx].questionGroups[gIdx];
    const lastNum = group.items.length
      ? Math.max(...group.items.map((i) => Number(i.questionNumber) || 0))
      : group.groupStart - 1;
    group.items.push({
      questionNumber: lastNum + 1,
      questionText: '',
      options: null,
    });
    applyParsedUpdate(next);
  };

  const removeQuestion = (pIdx, gIdx, qIdx) => {
    const next = structuredClone(parsed);
    next.passages[pIdx].questionGroups[gIdx].items.splice(qIdx, 1);
    applyParsedUpdate(next);
  };

  const moveQuestion = (pIdx, gIdx, qIdx, dir) => {
    const items = parsed.passages[pIdx].questionGroups[gIdx].items;
    const target = qIdx + dir;
    if (target < 0 || target >= items.length) return;
    const next = structuredClone(parsed);
    const list = next.passages[pIdx].questionGroups[gIdx].items;
    [list[qIdx], list[target]] = [list[target], list[qIdx]];
    applyParsedUpdate(next);
  };

  const removeGroup = (pIdx, gIdx) => {
    const next = structuredClone(parsed);
    next.passages[pIdx].questionGroups.splice(gIdx, 1);
    applyParsedUpdate(next);
  };

  const summary = validation?.summary;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            IELTS Reading Test Importer
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Paste your complete IELTS Reading practice test below. Our system will automatically
            identify passages, paragraphs, question groups, questions, answer options, and
            instructions.
          </p>
        </div>
        <Link
          href="/admin/reading/import/history"
          className="inline-flex h-9 items-center rounded-xl border border-border bg-card px-3.5 text-xs font-semibold hover:bg-muted self-start"
        >
          Import History
        </Link>
      </div>

      {status && (
        <div
          role={status.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm',
            status.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : status.type === 'warning'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-danger/30 bg-danger/10 text-danger'
          )}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : status.type === 'warning' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {/* Visual 4-Step Import Progress Guide */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { step: '1', label: 'Paste & Analyze', done: Boolean(parsed) },
          { step: '2', label: 'Review & Edit', done: Boolean(parsed) },
          { step: '3', label: 'Save to Supabase', done: Boolean(testId) },
          { step: '4', label: 'Answer Keys & Publish', done: false },
        ].map((item) => (
          <div
            key={item.step}
            className={cn(
              'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium',
              item.done
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-border bg-card text-muted-foreground'
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                item.done ? 'bg-emerald-500 text-white' : 'bg-muted text-foreground'
              )}
            >
              {item.done ? '✓' : item.step}
            </span>
            <span className="truncate">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Test Metadata + Plain-Text Paste Editor */}
      <Card className="p-6 space-y-5">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="import-title">Test Title</Label>
            <Input
              id="import-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. IELTS Reading Practice Test - Dogme 95, Saxophone and Space Clean-up"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-difficulty">Difficulty</Label>
            <select
              id="import-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-duration">Duration (min)</Label>
            <Input
              id="import-duration"
              type="number"
              min={10}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="import-desc">Description (optional)</Label>
            <Input
              id="import-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about the source or focus of this reading test..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-type">Test Type</Label>
            <select
              id="import-type"
              value={testType}
              onChange={(e) => setTestType(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="academic">Academic</option>
              <option value="general_training">General Training</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="raw-reading-text">Complete Plain-Text Reading Test</Label>
            <span className="text-xs text-muted-foreground">
              {rawText.length.toLocaleString()} characters
            </span>
          </div>
          <Textarea
            id="raw-reading-text"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste your complete IELTS Reading test here (PASSAGE 1: ..., Questions 1 - 5, etc.)..."
            className="min-h-[280px] font-mono text-xs leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleAnalyze} disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Analyze &amp; Parse Test
            </Button>
            <Button onClick={handleClear} variant="outline" disabled={isPending}>
              <Eraser className="h-4 w-4" />
              Clear text
            </Button>
          </div>

          {parsed && (
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={handleSaveDraft} variant="secondary" disabled={isPending}>
                <Save className="h-4 w-4" />
                Save as draft
              </Button>
              {testId && (
                <>
                  <Link
                    href={`/admin/reading/${testId}/answers`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
                  >
                    <KeyRound className="h-4 w-4" />
                    Answer Keys
                  </Link>
                  <Button onClick={handlePublish} variant="accent" disabled={isPending}>
                    <Rocket className="h-4 w-4" />
                    Publish Reading Test
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        {testId && (
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={practiceOnly}
              onChange={(e) => setPracticeOnly(e.target.checked)}
              className="accent-violet-600"
            />
            Allow publishing in Practice-Only mode if answer keys are not added yet (no auto-scoring).
          </label>
        )}
      </Card>

      {/* Step 3–5: Parsed Summary, Preview Tabs & Inline Editor */}
      {parsed && summary && (
        <div className="space-y-4">
          {/* Clear Next-Step Action Banner */}
          <Card className="border-primary/30 bg-primary/5 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {testId
                  ? 'Saved in Supabase as a draft! Next: add Answer Keys or click Publish.'
                  : 'Test parsed! Next step: click "Save as draft" to store it in Supabase.'}
              </p>
              <p className="text-xs text-muted-foreground">
                {testId
                  ? 'Students will see this test at /dashboard/reading as soon as you publish it.'
                  : 'You can edit any passage, instruction, or question in the tabs below before or after saving.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button onClick={handleSaveDraft} disabled={isPending} size="sm">
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {testId ? 'Update Draft in Supabase' : 'Save as draft'}
              </Button>
              {testId && (
                <Button onClick={handlePublish} variant="accent" size="sm" disabled={isPending}>
                  <Rocket className="h-4 w-4" />
                  Publish to Students
                </Button>
              )}
            </div>
          </Card>

          {/* Parsing Summary Strip */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-semibold">IELTS Reading Import Summary</h2>
              <Badge variant={validation.isValid ? 'success' : 'danger'}>
                {validation.isValid ? 'Ready to Save' : `${validation.errors.length} Error(s)`}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { label: 'Passages', value: summary.passagesCount },
                { label: 'Paragraphs', value: summary.paragraphsCount },
                { label: 'Question Groups', value: summary.questionGroupsCount },
                { label: 'Questions', value: summary.questionsCount },
                { label: 'MCQ Groups', value: summary.multipleChoiceGroups },
                { label: 'Headings', value: summary.matchingHeadingGroups },
                { label: 'Completion', value: summary.completionGroups },
                { label: 'T/F or Y/N', value: summary.tfngGroups },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-muted/60 p-3 text-center">
                  <p className="font-display text-xl font-bold">{stat.value}</p>
                  <p className="text-[11px] text-muted-foreground">{stat.label}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Preview Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
            {[
              { id: 'overview', label: 'Overview' },
              ...parsed.passages.map((p, idx) => ({
                id: `passage-${idx}`,
                label: `Passage ${p.passageNumber}`,
              })),
              { id: 'questions', label: `Questions (${summary.questionsCount})` },
              {
                id: 'validation',
                label: `Validation Report (${validation.errors.length + validation.warnings.length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'rounded-xl px-3.5 py-2 text-xs font-semibold transition',
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab: Overview */}
          {activeTab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-3">
              {validation.passageStatuses.map((ps, pIdx) => (
                <Card key={ps.passageNumber} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Badge
                      variant={
                        ps.status === 'valid'
                          ? 'success'
                          : ps.status === 'warning'
                            ? 'warning'
                            : 'danger'
                      }
                      className="capitalize"
                    >
                      {ps.status}
                    </Badge>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => movePassage(pIdx, -1)}
                        disabled={pIdx === 0}
                        className="rounded border border-border p-1 disabled:opacity-30"
                        title="Move passage up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePassage(pIdx, 1)}
                        disabled={pIdx === parsed.passages.length - 1}
                        className="rounded border border-border p-1 disabled:opacity-30"
                        title="Move passage down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <h3 className="font-display text-base font-semibold">
                    Passage {ps.passageNumber}: {ps.title}
                  </h3>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-muted/60 p-2">
                      <p className="font-bold">{ps.paragraphs}</p>
                      <p className="text-muted-foreground">Paras</p>
                    </div>
                    <div className="rounded-lg bg-muted/60 p-2">
                      <p className="font-bold">{ps.groups}</p>
                      <p className="text-muted-foreground">Groups</p>
                    </div>
                    <div className="rounded-lg bg-muted/60 p-2">
                      <p className="font-bold">{ps.questions}</p>
                      <p className="text-muted-foreground">Qs</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab(`passage-${pIdx}`)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Inspect &amp; edit passage →
                  </button>
                </Card>
              ))}
            </div>
          )}

          {/* Tab: Individual Passage */}
          {activeTab.startsWith('passage-') && (() => {
            const pIdx = Number(activeTab.replace('passage-', ''));
            const passage = parsed.passages[pIdx];
            if (!passage) return null;

            return (
              <Card className="p-6 space-y-5">
                <div className="space-y-2">
                  <Label>Passage {passage.passageNumber} Title</Label>
                  <Input
                    value={passage.title}
                    onChange={(e) => updatePassageField(pIdx, 'title', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Full Verbatim Passage Content</Label>
                  <Textarea
                    value={passage.content}
                    onChange={(e) => updatePassageField(pIdx, 'content', e.target.value)}
                    className="min-h-[260px] text-sm leading-relaxed"
                  />
                </div>
                {passage.paragraphs?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Detected Paragraphs ({passage.paragraphs.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {passage.paragraphs.map((para, i) => (
                        <Badge key={i} variant="outline">
                          {para.paragraphLabel ? `Paragraph ${para.paragraphLabel}` : `¶${para.paragraphOrder}`}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })()}

          {/* Tab: Editable Questions */}
          {activeTab === 'questions' && (
            <div className="space-y-5">
              {parsed.passages.map((passage, pIdx) => (
                <div key={passage.passageNumber} className="space-y-4">
                  <h3 className="font-display text-base font-bold flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Passage {passage.passageNumber}: {passage.title}
                  </h3>

                  {passage.questionGroups.map((group, gIdx) => (
                    <Card key={gIdx} className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="primary">
                            Q{group.groupStart}–Q{group.groupEnd}
                          </Badge>
                          <select
                            value={group.questionType}
                            onChange={(e) => updateGroupField(pIdx, gIdx, 'questionType', e.target.value)}
                            className="h-8 rounded-lg border border-input bg-card px-2 text-xs font-medium"
                          >
                            {IMPORT_QUESTION_TYPES.map((qt) => (
                              <option key={qt.id} value={qt.id}>
                                {qt.label}
                              </option>
                            ))}
                          </select>
                          {group.answerLimit && (
                            <Badge variant="warning">{group.answerLimit}</Badge>
                          )}
                          {group.requiredAnswers > 1 && (
                            <Badge variant="accent">Requires {group.requiredAnswers} answers</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addQuestionToGroup(pIdx, gIdx)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Q
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => removeGroup(pIdx, gIdx)}
                            className="text-danger hover:bg-danger/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs">Group Instructions</Label>
                        <Textarea
                          value={group.instructions || ''}
                          onChange={(e) => updateGroupField(pIdx, gIdx, 'instructions', e.target.value)}
                          className="min-h-[60px] text-xs"
                        />
                      </div>

                      {Array.isArray(group.sharedOptions) && group.sharedOptions.length > 0 && (
                        <div className="rounded-xl bg-muted/50 p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                            Shared Options ({group.sharedOptions.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {group.sharedOptions.map((opt, oIdx) => (
                              <Badge key={oIdx} variant="outline" className="text-[11px]">
                                <strong>{opt.key}</strong>: {opt.text}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {group.items.map((item, qIdx) => (
                          <div
                            key={qIdx}
                            className="flex flex-col gap-2 rounded-xl border border-border bg-background/60 p-3 sm:flex-row sm:items-start"
                          >
                            <Input
                              type="number"
                              value={item.questionNumber}
                              onChange={(e) =>
                                updateQuestionField(
                                  pIdx,
                                  gIdx,
                                  qIdx,
                                  'questionNumber',
                                  Number(e.target.value)
                                )
                              }
                              className="w-16 h-9 text-center font-bold shrink-0"
                            />
                            <div className="flex-1 space-y-2">
                              <Input
                                value={item.questionText}
                                onChange={(e) =>
                                  updateQuestionField(pIdx, gIdx, qIdx, 'questionText', e.target.value)
                                }
                                className="h-9 text-xs"
                                placeholder="Question text..."
                              />
                              {Array.isArray(item.options) && item.options.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {item.options.map((opt, oIdx) => (
                                    <Badge key={oIdx} variant="outline" className="text-[10px]">
                                      {typeof opt === 'string' ? opt : `${opt.key}: ${opt.text}`}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => moveQuestion(pIdx, gIdx, qIdx, -1)}
                                disabled={qIdx === 0}
                                className="rounded border border-border p-1.5 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveQuestion(pIdx, gIdx, qIdx, 1)}
                                disabled={qIdx === group.items.length - 1}
                                className="rounded border border-border p-1.5 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeQuestion(pIdx, gIdx, qIdx)}
                                className="rounded border border-border p-1.5 text-danger hover:bg-danger/10"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Tab: Validation Report */}
          {activeTab === 'validation' && (
            <Card className="p-6 space-y-5">
              {validation.errors.length === 0 && validation.warnings.length === 0 ? (
                <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                  <div>
                    <p className="font-semibold">All validation checks passed!</p>
                    <p className="text-xs text-muted-foreground">
                      No missing numbers, duplicates, or structural warnings detected.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {validation.errors.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-danger">
                        Errors ({validation.errors.length})
                      </h3>
                      <ul className="space-y-1.5">
                        {validation.errors.map((err, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2 text-xs text-danger"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{err}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {validation.warnings.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                        Warnings ({validation.warnings.length})
                      </h3>
                      <ul className="space-y-1.5">
                        {validation.warnings.map((warn, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300"
                          >
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{warn}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
