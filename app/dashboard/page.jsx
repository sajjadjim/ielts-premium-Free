import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Clock,
  FileText,
  Flame,
  Headphones,
  Mic,
  PenTool,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { getDashboardOverview } from '@/lib/services/dashboard.service';
import { LEARNING_MODULES, getLevelInfo } from '@/lib/constants/platform';
import { formatDuration } from '@/lib/utils/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DailyGoalCard } from '@/components/dashboard/daily-goal-card';

export const metadata = {
  title: 'Dashboard',
};

const MODULE_ICONS = {
  reading: BookOpen,
  writing: PenTool,
  listening: Headphones,
  speaking: Mic,
};

const MODULE_STYLES = {
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  purple: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  teal: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
};

function getMotivationalMessage(stats) {
  if (stats.currentStreak >= 7) {
    return `Amazing consistency — ${stats.currentStreak} days in a row! Keep protecting your streak.`;
  }
  if (stats.currentStreak >= 3) {
    return 'Great job! You are building a consistent study habit.';
  }
  if (stats.totalSessions > 0) {
    return 'Keep going! Every practice session brings you closer to your target band.';
  }
  return 'One step closer to your IELTS goal! Start your first Reading or Writing session today.';
}

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireUser();
  const data = await getDashboardOverview(supabase, user.id, profile);
  const { stats, dailyGoal, recentlyReadResources } = data;
  const levelInfo = getLevelInfo(stats.totalXp);

  const firstName =
    (profile?.full_name || user?.user_metadata?.full_name || 'Learner').split(' ')[0];

  const statCards = [
    {
      label: 'Total Study Time',
      value: formatDuration(stats.totalStudyMinutes),
      icon: Clock,
      tone: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Practice Sessions',
      value: String(stats.totalSessions),
      icon: CalendarCheck,
      tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    },
    {
      label: 'Reading Completed',
      value: String(stats.readingCompleted),
      icon: BookOpen,
      tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Writing Completed',
      value: String(stats.writingCompleted),
      icon: PenTool,
      tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Current Streak',
      value: `${stats.currentStreak}d`,
      icon: Flame,
      tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Longest Streak',
      value: `${stats.longestStreak}d`,
      icon: Trophy,
      tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="relative overflow-hidden border-primary/20 bg-gradient-to-br from-blue-600 to-violet-600 p-6 text-white shadow-elevated sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl"
        />
        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white">
              <Sparkles className="h-3.5 w-3.5" />
              Level {levelInfo.level}: {levelInfo.title} · {levelInfo.totalXp} XP
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {firstName}!
            </h1>
            <p className="mt-1.5 text-sm text-blue-100 sm:text-base">
              {getMotivationalMessage(stats)}
            </p>
          </div>
          {profile?.target_band && (
            <div className="shrink-0 rounded-2xl bg-white/15 px-5 py-3 text-center backdrop-blur-sm">
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-100">
                Target Band
              </p>
              <p className="font-display text-3xl font-extrabold">{Number(profile.target_band).toFixed(1)}</p>
            </div>
          )}
        </div>
      </Card>

      {/* Overview Stats */}
      <section aria-label="Overview statistics" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {statCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4">
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-3 font-display text-2xl font-bold tracking-tight">{item.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.label}</p>
            </Card>
          );
        })}
      </section>

      {/* Learning Modules */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Learning Modules</h2>
          <Link href="/dashboard/resources" className="text-xs font-medium text-primary hover:underline">
            Browse PDF Resource Library →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {LEARNING_MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id] || BookOpen;
            const isLive = mod.status === 'active';
            return (
              <Card
                key={mod.id}
                className="flex flex-col justify-between p-5 transition hover:border-primary/40 hover:shadow-elevated"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${MODULE_STYLES[mod.color]}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge variant={isLive ? 'success' : 'outline'}>{mod.badge}</Badge>
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold">{mod.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {mod.description}
                  </p>
                </div>
                <div className="mt-4">
                  <Link
                    href={mod.href}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isLive ? 'text-primary hover:underline' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isLive ? 'Open module' : 'View roadmap'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Daily Goal + Level Progress + Recently Read PDFs */}
      <div className="grid gap-6 lg:grid-cols-3">
        <DailyGoalCard
          targetMinutes={dailyGoal.targetMinutes}
          completedMinutes={dailyGoal.completedMinutes}
        />

        {/* Level Progression Card */}
        <Card className="p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <Zap className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold">Level Progress</h2>
                <p className="text-xs text-muted-foreground">
                  Level {levelInfo.level} · {levelInfo.title}
                </p>
              </div>
            </div>
            <div className="mt-6 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-foreground">{levelInfo.totalXp} XP</span>
                <span className="text-muted-foreground">
                  {levelInfo.nextLevel
                    ? `${levelInfo.xpToNextLevel} XP to Level ${levelInfo.nextLevel.level}`
                    : 'Max level reached!'}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-500"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
          <Link
            href="/dashboard/achievements"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            View rewards &amp; badges
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>

        {/* Recently Read PDF Resources */}
        <Card className="p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold">Recently Read</h2>
                  <p className="text-xs text-muted-foreground">PDF Resource Library</p>
                </div>
              </div>
            </div>

            {recentlyReadResources.length === 0 ? (
              <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                No recently read PDFs yet. Open a study guide from the Resource Library to resume
                reading right where you left off.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {recentlyReadResources.map((item) => (
                  <li key={item.resource_id}>
                    <Link
                      href={`/dashboard/resources/${item.resource_id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs transition hover:bg-muted/60"
                    >
                      <span className="truncate font-medium text-foreground">
                        {item.resource_library.title}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        p. {item.last_viewed_page}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link
            href="/dashboard/resources"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            Open Resource Library
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>
    </div>
  );
}
