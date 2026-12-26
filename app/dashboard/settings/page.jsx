import { requireUser } from '@/lib/services/auth.service';
import { Card } from '@/components/ui/card';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { ProfileEditor } from '@/components/profile/profile-editor';

export const metadata = {
  title: 'Settings',
};

export default async function SettingsPage() {
  const { user, profile } = await requireUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Customize your study goal, timezone, exam track, and appearance.
        </p>
      </div>

      <Card className="flex items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-display text-base font-semibold">Appearance</h2>
          <p className="text-xs text-muted-foreground">
            Switch between light and dark theme across the platform.
          </p>
        </div>
        <ThemeToggle />
      </Card>

      <ProfileEditor user={user} profile={profile} />
    </div>
  );
}
