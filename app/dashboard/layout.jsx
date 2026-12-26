import { requireUser } from '@/lib/services/auth.service';
import { DashboardShell } from '@/components/dashboard/dashboard-shell';
import { FirebaseTokenSync } from '@/components/providers/firebase-token-sync';
import { ActiveStudyTracker } from '@/components/providers/active-study-tracker';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }) {
  const { supabase, user, profile, isAdmin } = await requireUser();

  const [unreadRes, recentRes] = await Promise.all([
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false),
    supabase
      .from('notifications')
      .select('id, title, message, notification_type, is_read, action_url, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  return (
    <>
      <FirebaseTokenSync />
      <ActiveStudyTracker />
      <DashboardShell
        user={user}
        profile={profile}
        isAdmin={isAdmin}
        unreadNotifications={unreadRes.count || 0}
        recentNotifications={recentRes.data || []}
      >
        {children}
      </DashboardShell>
    </>
  );
}
