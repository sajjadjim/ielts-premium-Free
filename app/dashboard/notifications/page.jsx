import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { requireUser } from '@/lib/services/auth.service';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/lib/actions/profile.actions';
import { formatDisplayDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Notifications',
};

export default async function NotificationsPage() {
  const { supabase, user } = await requireUser();
  const { data: notifications } = await supabase
    .from('notifications')
    .select('id, title, message, notification_type, is_read, action_url, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  const list = notifications || [];
  const hasUnread = list.some((n) => !n.is_read);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Achievement unlocks, streak milestones, and study updates.
          </p>
        </div>
        {hasUnread && (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline" size="sm">
              <CheckCheck className="h-4 w-4" />
              Mark all as read
            </Button>
          </form>
        )}
      </div>

      {list.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-4">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="font-display text-base font-semibold">No notifications yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Updates about your practice sessions, streaks, and achievements will appear here.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((notif) => (
            <Card
              key={notif.id}
              className={`p-5 transition ${!notif.is_read ? 'border-primary/40 bg-primary/5' : ''}`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold">{notif.title}</h2>
                    <Badge variant="outline" className="capitalize">
                      {notif.notification_type}
                    </Badge>
                    {!notif.is_read && <Badge variant="primary">New</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{notif.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(notif.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {notif.action_url && (
                    <Link
                      href={notif.action_url}
                      className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                    >
                      Open
                    </Link>
                  )}
                  {!notif.is_read && (
                    <form action={markNotificationReadAction.bind(null, notif.id)}>
                      <Button type="submit" variant="ghost" size="sm">
                        Mark read
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
