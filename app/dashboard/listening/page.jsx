import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Headphones } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'IELTS Listening — Coming Soon',
};

const PLANNED_FEATURES = [
  'Four listening sections with synchronized audio playback',
  '40 questions supporting multiple-choice, form completion, map labeling, and matching',
  'Audio progress tracking and exam countdown timer',
  'Automatic scoring with configurable band conversion table',
];

export default function ListeningComingSoonPage() {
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
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
          <Headphones className="h-7 w-7" />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            IELTS Listening
          </h1>
          <Badge variant="outline">Coming Soon</Badge>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The Listening module is planned for a future release and is already accounted for in our
          database and dashboard architecture. Practice content will be uploaded directly by the
          administrator when launched.
        </p>

        <ul className="mt-6 space-y-2.5">
          {PLANNED_FEATURES.map((feat) => (
            <li key={feat} className="flex items-start gap-2.5 text-sm text-foreground">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-500" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
