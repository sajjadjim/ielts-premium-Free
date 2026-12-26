import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mic } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'IELTS Speaking — Coming Soon',
};

const PLANNED_FEATURES = [
  'Structured Part 1, Part 2 cue cards, and Part 3 discussion prompts',
  'Preparation timer, browser audio recording, and playback review',
  'Speech-to-text transcription and future AI feedback integration',
  'Rubric feedback across Fluency, Lexical Resource, Grammar, and Pronunciation',
];

export default function SpeakingComingSoonPage() {
  return (
    <div className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <Card className="p-8 sm:p-10">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Mic className="h-7 w-7" />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            IELTS Speaking
          </h1>
          <Badge variant="outline">Coming Soon</Badge>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The Speaking module is scheduled for a future release. Cue cards and speaking practice
          prompts will be provided exclusively by the administrator when this module goes live.
        </p>

        <ul className="mt-6 space-y-2.5">
          {PLANNED_FEATURES.map((feat) => (
            <li key={feat} className="flex items-start gap-2.5 text-sm text-foreground">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
