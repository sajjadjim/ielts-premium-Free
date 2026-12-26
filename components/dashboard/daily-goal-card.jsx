'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, Pencil, Target } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateDailyGoalAction } from '@/lib/actions/profile.actions';

export function DailyGoalCard({ targetMinutes = 60, completedMinutes = 0 }) {
  const [editing, setEditing] = useState(false);
  const [goalInput, setGoalInput] = useState(String(targetMinutes));
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const safeTarget = Math.max(10, Number(targetMinutes) || 60);
  const safeCompleted = Math.max(0, Number(completedMinutes) || 0);
  const remaining = Math.max(0, safeTarget - safeCompleted);
  const percent = Math.min(100, Math.round((safeCompleted / safeTarget) * 100));
  const isGoalMet = safeCompleted >= safeTarget;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  const handleSave = (e) => {
    e.preventDefault();
    setError('');
    const parsed = Number(goalInput);
    if (!Number.isInteger(parsed) || parsed < 10 || parsed > 480) {
      setError('Enter a whole number between 10 and 480 minutes.');
      return;
    }

    startTransition(async () => {
      const res = await updateDailyGoalAction(parsed);
      if (!res?.ok) {
        setError(res?.error || 'Could not update goal.');
      } else {
        setEditing(false);
      }
    });
  };

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Target className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold">Daily Study Goal</h2>
            <p className="text-xs text-muted-foreground">Stay consistent every day</p>
          </div>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setGoalInput(String(safeTarget));
              setEditing(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <Pencil className="h-3 w-3" />
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="mt-5 space-y-3">
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={10}
              max={480}
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              aria-label="Daily study goal in minutes"
              className="w-28"
            />
            <span className="text-sm text-muted-foreground">minutes / day</span>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? 'Saving...' : 'Save goal'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setError('');
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-5 flex items-center gap-5">
          <div className="relative h-24 w-24 shrink-0">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="text-muted"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className={isGoalMet ? 'text-emerald-500 transition-all duration-500' : 'text-primary transition-all duration-500'}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-lg font-bold">{percent}%</span>
            </div>
          </div>

          <div className="flex-1 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Daily target</span>
              <span className="font-semibold">{safeTarget} min</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Completed today</span>
              <span className="font-semibold text-primary">{safeCompleted} min</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Remaining</span>
              {isGoalMet ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Goal reached!
                </span>
              ) : (
                <span className="font-semibold">{remaining} min</span>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
