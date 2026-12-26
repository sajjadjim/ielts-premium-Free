import Link from 'next/link';
import {
  Award,
  BookOpen,
  Calendar,
  Flame,
  MapPin,
  PenTool,
  Target,
  Trophy,
} from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import { getDashboardOverview } from '@/lib/services/dashboard.service';
import { formatDisplayDate } from '@/lib/utils/date';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ProfileEditor } from '@/components/profile/profile-editor';

export const metadata = {
  title: 'Profile',
};

export default async function ProfilePage() {
  const { supabase, user, profile } = await requireUser();
  const [overview, unlockedRes] = await Promise.all([
    getDashboardOverview(supabase, user.id, profile),
    supabase
      .from('user_achievements')
      .select('unlocked_at, achievements ( id, name, description, icon, xp_reward )')
      .eq('user_id', user.id)
      .order('unlocked_at', { ascending: false }),
  ]);

  const { stats, recentWriting } = overview;
  const unlockedAchievements = (unlockedRes.data || []).filter((e) => e.achievements);
  const location = [profile?.city, profile?.country].filter(Boolean).join(', ');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">My Profile</h1>
        <p className="text-sm text-muted-foreground">
          View your IELTS progress snapshot and manage optional profile details.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar
              src={profile?.avatar_url || user?.user_metadata?.avatar_url}
              name={profile?.full_name}
              email={user?.email}
              size="lg"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold">
                  {profile?.full_name || user?.user_metadata?.full_name || 'Student'}
                </h2>
                <Badge variant="primary" className="capitalize">
                  {profile?.test_type === 'general_training' ? 'General Training' : 'Academic'}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {formatDisplayDate(profile?.created_at || user?.created_at)}
                </span>
                {location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {location}
                  </span>
                )}
                {profile?.target_band && (
                  <span className="inline-flex items-center gap-1 text-primary font-medium">
                    <Target className="h-3.5 w-3.5" />
                    Target Band {Number(profile.target_band).toFixed(1)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-6 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Study Days', value: stats.totalActiveDays, icon: Calendar },
            { label: 'Current Streak', value: `${stats.currentStreak}d`, icon: Flame },
            { label: 'Longest Streak', value: `${stats.longestStreak}d`, icon: Trophy },
            { label: 'Reading Tests', value: stats.readingCompleted, icon: BookOpen },
            { label: 'Writing Tasks', value: stats.writingCompleted, icon: PenTool },
            {
              label: 'Avg. Reading Band',
              value: stats.averageReadingBand !== null ? stats.averageReadingBand.toFixed(1) : '—',
              icon: Target,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-xl bg-muted/60 p-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </div>
                <p className="mt-1 font-display text-xl font-bold">{item.value}</p>
              </div>
            );
          })}
        </div>
      </Card>

      <ProfileEditor user={user} profile={profile} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Recent Writing Activity</h3>
            <Link href="/dashboard/writing" className="text-xs font-medium text-primary hover:underline">
              Open Writing
            </Link>
          </div>
          {recentWriting.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No writing practice history yet.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentWriting.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {sub.writing_tasks?.title || 'Writing Task'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {sub.word_count} words · {formatDisplayDate(sub.updated_at)}
                    </p>
                  </div>
                  <Badge variant={sub.status === 'evaluated' ? 'success' : 'outline'} className="capitalize">
                    {sub.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Earned Achievements</h3>
            <Link href="/dashboard/achievements" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          {unlockedAchievements.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No achievements unlocked yet. Complete your first practice session to earn your First
              Step badge.
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {unlockedAchievements.map((entry) => (
                <li
                  key={entry.achievements.id}
                  className="flex items-start gap-3 rounded-xl border border-border p-3"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Award className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{entry.achievements.name}</p>
                    <p className="text-xs text-muted-foreground">{entry.achievements.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
