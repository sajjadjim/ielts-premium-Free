import { getLocalDateString } from '@/lib/utils/date';

export async function getDashboardOverview(supabase, userId, profile) {
  const timeZone = profile?.timezone || 'UTC';
  const today = getLocalDateString(new Date(), timeZone);

  const [
    streakRes,
    rewardsRes,
    dailyAllRes,
    readingCompletedRes,
    writingCompletedRes,
    sessionsCountRes,
    unreadNotifRes,
    recentNotifRes,
    recentResourcesRes,
    recentDraftsRes,
  ] = await Promise.all([
    supabase
      .from('user_streaks')
      .select('current_streak, longest_streak, total_active_days, last_activity_date')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('user_rewards')
      .select('total_xp, current_level')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('daily_activity')
      .select('activity_date, total_study_minutes, total_sessions')
      .eq('user_id', userId),
    supabase
      .from('reading_attempts')
      .select('id, estimated_band', { count: 'exact' })
      .eq('user_id', userId)
      .eq('status', 'completed'),
    supabase
      .from('writing_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .in('status', ['submitted', 'evaluated']),
    supabase
      .from('study_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_qualifying', true),
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false),
    supabase
      .from('notifications')
      .select('id, title, message, notification_type, is_read, action_url, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(6),
    supabase
      .from('resource_reading_progress')
      .select(
        `
        resource_id,
        last_opened_at,
        last_viewed_page,
        total_pages,
        resource_library (
          id,
          title,
          thumbnail_url,
          file_size,
          is_published
        )
      `
      )
      .eq('user_id', userId)
      .order('last_opened_at', { ascending: false })
      .limit(4),
    supabase
      .from('writing_submissions')
      .select('id, task_id, status, word_count, updated_at, writing_tasks ( title, task_type )')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(3),
  ]);

  const dailyRows = dailyAllRes.data || [];
  const totalStudyMinutes = dailyRows.reduce(
    (sum, row) => sum + (Number(row.total_study_minutes) || 0),
    0
  );
  const todayRow = dailyRows.find((r) => r.activity_date === today);
  const completedTodayMinutes = Number(todayRow?.total_study_minutes) || 0;

  const readingRows = readingCompletedRes.data || [];
  const bandedRows = readingRows.filter(
    (r) => r.estimated_band !== null && r.estimated_band !== undefined
  );
  const averageReadingBand =
    bandedRows.length > 0
      ? Number(
          (
            bandedRows.reduce((sum, r) => sum + Number(r.estimated_band), 0) /
            bandedRows.length
          ).toFixed(1)
        )
      : null;

  const recentlyReadResources = (recentResourcesRes.data || []).filter(
    (item) => item.resource_library && item.resource_library.is_published
  );

  return {
    stats: {
      totalStudyMinutes,
      totalSessions: sessionsCountRes.count || 0,
      readingCompleted: readingCompletedRes.count || 0,
      writingCompleted: writingCompletedRes.count || 0,
      currentStreak: streakRes.data?.current_streak || 0,
      longestStreak: streakRes.data?.longest_streak || 0,
      totalActiveDays: streakRes.data?.total_active_days || 0,
      averageReadingBand,
      totalXp: rewardsRes.data?.total_xp || 0,
    },
    dailyGoal: {
      targetMinutes: profile?.daily_study_goal_minutes || 60,
      completedMinutes: completedTodayMinutes,
    },
    unreadNotifications: unreadNotifRes.count || 0,
    recentNotifications: recentNotifRes.data || [],
    recentlyReadResources,
    recentWriting: recentDraftsRes.data || [],
  };
}
