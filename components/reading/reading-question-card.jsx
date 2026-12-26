'use client';

import { Flag } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/format';
import { READING_QUESTION_TYPES } from '@/lib/constants/platform';

const TYPE_LABELS = {
  ...Object.fromEntries(READING_QUESTION_TYPES.map((t) => [t.id, t.label])),
  multiple_choice_single: 'Multiple Choice',
  multiple_choice_multiple: 'Multiple Choice (Multiple)',
  diagram_labelling: 'Diagram Labelling',
};

/**
 * Renders any of the 14 IELTS Reading question types cleanly.
 */
export function ReadingQuestionCard({
  question,
  value = '',
  isFlagged = false,
  onChange,
  onToggleFlag,
  isFocused = false,
  strictMode = false,
}) {
  const options = question.options;
  const wordLimit = options?.word_limit || null;
  const choices = Array.isArray(options)
    ? options.map((o) =>
        typeof o === 'string' ? { key: o, text: o } : { key: o.key || o.value, text: o.text || o.label }
      )
    : Array.isArray(options?.choices)
      ? options.choices.map((o) =>
          typeof o === 'string' ? { key: o, text: o } : { key: o.key || o.value, text: o.text || o.label }
        )
      : null;

  const isTfng = question.question_type === 'true_false_not_given';
  const isYnng = question.question_type === 'yes_no_not_given';
  const isDropdownType = [
    'matching_headings',
    'matching_information',
    'matching_features',
    'matching_sentence_endings',
    'summary_completion',
  ].includes(question.question_type) && choices && choices.length > 0;

  const isRadioChoice =
    ['multiple_choice', 'multiple_choice_single', 'multiple_choice_multiple'].includes(
      question.question_type
    ) &&
    choices &&
    choices.length > 0;

  const defaultTfngChoices = isTfng
    ? [
        { key: 'TRUE', text: 'TRUE' },
        { key: 'FALSE', text: 'FALSE' },
        { key: 'NOT GIVEN', text: 'NOT GIVEN' },
      ]
    : isYnng
      ? [
          { key: 'YES', text: 'YES' },
          { key: 'NO', text: 'NO' },
          { key: 'NOT GIVEN', text: 'NOT GIVEN' },
        ]
      : null;

  return (
    <div
      id={`question-${question.question_order}`}
      className={cn(
        'scroll-mt-24 rounded-2xl border bg-card p-5 transition',
        isFocused ? 'border-primary ring-2 ring-primary/15' : 'border-border'
      )}
    >
      {question.question_group_instructions && (
        <div className="mb-4 rounded-xl bg-primary/5 border border-primary/15 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
          {question.question_group_instructions}
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
            {question.question_order}
          </span>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-[10px]">
                {TYPE_LABELS[question.question_type] || question.question_type}
              </Badge>
              {wordLimit && (
                <Badge variant="warning" className="text-[10px]">
                  {wordLimit}
                </Badge>
              )}
            </div>
            <p className="text-sm font-medium leading-relaxed text-foreground">
              {question.question_text}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleFlag(question.id)}
          aria-label={isFlagged ? 'Remove review flag' : 'Mark for review'}
          title={isFlagged ? 'Remove flag' : 'Mark for review'}
          className={cn(
            'shrink-0 rounded-lg border p-1.5 transition',
            isFlagged
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
              : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <Flag className={cn('h-3.5 w-3.5', isFlagged && 'fill-current')} />
        </button>
      </div>

      {question.image_url && (
        <div className="mt-4 overflow-hidden rounded-xl border border-border bg-muted/30 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.image_url}
            alt={`Figure for question ${question.question_order}`}
            className="mx-auto max-h-64 w-auto rounded-lg object-contain"
          />
        </div>
      )}

      <div className="mt-4">
        {defaultTfngChoices ? (
          <div className="flex flex-wrap gap-2">
            {defaultTfngChoices.map((opt) => {
              const selected = String(value).toUpperCase() === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChange(question.id, opt.key)}
                  className={cn(
                    'rounded-xl border px-3.5 py-2 text-xs font-semibold transition',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  )}
                >
                  {opt.text}
                </button>
              );
            })}
          </div>
        ) : isRadioChoice ? (
          <div className="space-y-2">
            {choices.map((opt) => {
              const selected = String(value) === String(opt.key);
              return (
                <label
                  key={opt.key}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition',
                    selected
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-card hover:bg-muted/60'
                  )}
                >
                  <input
                    type="radio"
                    name={`q-${question.id}`}
                    checked={selected}
                    onChange={() => onChange(question.id, opt.key)}
                    className="mt-0.5 accent-blue-600"
                  />
                  <span>
                    <span className="font-semibold mr-1.5">{opt.key}.</span>
                    {opt.text !== opt.key ? opt.text : ''}
                  </span>
                </label>
              );
            })}
          </div>
        ) : isDropdownType ? (
          <div className="space-y-2">
            <select
              value={value || ''}
              onChange={(e) => onChange(question.id, e.target.value)}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select an answer...</option>
              {choices.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.key} — {opt.text}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <Input
            value={value || ''}
            onChange={(e) => onChange(question.id, e.target.value)}
            placeholder={
              wordLimit ? `Type your answer (${wordLimit.toLowerCase()})...` : 'Type your answer...'
            }
            aria-label={`Answer for question ${question.question_order}`}
            spellCheck={!strictMode}
            autoCorrect={strictMode ? 'off' : undefined}
            autoCapitalize={strictMode ? 'off' : undefined}
            autoComplete={strictMode ? 'off' : undefined}
            data-gramm={strictMode ? 'false' : undefined}
            data-enable-grammarly={strictMode ? 'false' : undefined}
            data-lt-active={strictMode ? 'false' : undefined}
          />
        )}
      </div>
    </div>
  );
}
