'use client';

import { useState, useTransition } from 'react';
import { Camera, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { updateProfileAction, updateAvatarUrlAction } from '@/lib/actions/profile.actions';
import { detectBrowserTimezone } from '@/lib/utils/date';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

const BAND_OPTIONS = ['4.0', '4.5', '5.0', '5.5', '6.0', '6.5', '7.0', '7.5', '8.0', '8.5', '9.0'];

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
];

export function ProfileEditor({ user, profile }) {
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState(null); // { type: 'success' | 'error', message }
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(
    profile?.avatar_url || user?.user_metadata?.avatar_url || null
  );
  const [timezone, setTimezone] = useState(profile?.timezone || 'UTC');

  const timezoneOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatus({ type: 'error', message: 'Please select a valid image file.' });
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setStatus({ type: 'error', message: 'Avatar image must be smaller than 3 MB.' });
      return;
    }
    if (!isSupabaseConfigured()) {
      setStatus({ type: 'error', message: 'Supabase Storage is not configured.' });
      return;
    }

    try {
      setUploadingAvatar(true);
      setStatus(null);
      const supabase = createClient();
      const ext = file.name.split('.').pop() || 'png';
      const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadError) {
        setStatus({
          type: 'error',
          message: `${uploadError.message} (Ensure the "avatars" bucket exists in Supabase Storage.)`,
        });
        return;
      }

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = urlData?.publicUrl;
      if (publicUrl) {
        const res = await updateAvatarUrlAction(publicUrl);
        if (res?.ok) {
          setAvatarUrl(publicUrl);
          setStatus({ type: 'success', message: 'Profile picture updated.' });
        } else {
          setStatus({ type: 'error', message: res?.error || 'Could not save avatar URL.' });
        }
      }
    } catch (err) {
      setStatus({ type: 'error', message: err?.message || 'Avatar upload failed.' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setStatus(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await updateProfileAction(formData);
      if (res?.ok) {
        setStatus({ type: 'success', message: res.message || 'Profile saved.' });
      } else {
        setStatus({ type: 'error', message: res?.error || 'Failed to save changes.' });
      }
    });
  };

  return (
    <Card className="p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar
              src={avatarUrl}
              name={profile?.full_name}
              email={user?.email}
              size="lg"
            />
            <label
              htmlFor="avatar-upload"
              title="Upload profile picture"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition hover:bg-muted"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleAvatarUpload}
                disabled={uploadingAvatar}
              />
            </label>
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold">Edit Profile</h2>
            <p className="text-xs text-muted-foreground">
              All fields below are optional. Update them whenever you like.
            </p>
          </div>
        </div>
      </div>

      {status && (
        <div
          role={status.type === 'error' ? 'alert' : 'status'}
          className={`mb-6 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            status.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-danger/30 bg-danger/10 text-danger'
          }`}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="full_name">Full name</Label>
            <Input
              id="full_name"
              name="full_name"
              defaultValue={profile?.full_name || user?.user_metadata?.full_name || ''}
              placeholder="Your name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input id="email" value={user?.email || ''} disabled />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="country">Country (optional)</Label>
            <Input
              id="country"
              name="country"
              defaultValue={profile?.country || ''}
              placeholder="e.g. Bangladesh"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">City (optional)</Label>
            <Input
              id="city"
              name="city"
              defaultValue={profile?.city || ''}
              placeholder="e.g. Dhaka"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="test_type">IELTS test type</Label>
            <select
              id="test_type"
              name="test_type"
              defaultValue={profile?.test_type || 'academic'}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="academic">Academic</option>
              <option value="general_training">General Training</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="current_band">Current band (optional)</Label>
            <select
              id="current_band"
              name="current_band"
              defaultValue={profile?.current_band ? String(profile.current_band) : ''}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Not set</option>
              {BAND_OPTIONS.map((band) => (
                <option key={band} value={band}>
                  Band {band}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="target_band">Target band (optional)</Label>
            <select
              id="target_band"
              name="target_band"
              defaultValue={profile?.target_band ? String(profile.target_band) : ''}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Not set</option>
              {BAND_OPTIONS.map((band) => (
                <option key={band} value={band}>
                  Band {band}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="target_exam_date">Target exam date (optional)</Label>
            <Input
              id="target_exam_date"
              name="target_exam_date"
              type="date"
              defaultValue={profile?.target_exam_date || ''}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="daily_study_goal_minutes">Daily study goal (min)</Label>
            <Input
              id="daily_study_goal_minutes"
              name="daily_study_goal_minutes"
              type="number"
              min={10}
              max={480}
              defaultValue={profile?.daily_study_goal_minutes || 60}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="timezone">Timezone</Label>
              <button
                type="button"
                onClick={() => setTimezone(detectBrowserTimezone())}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Auto-detect
              </button>
            </div>
            <select
              id="timezone"
              name="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="preferred_study_goal">Preferred study goal (optional)</Label>
          <Input
            id="preferred_study_goal"
            name="preferred_study_goal"
            defaultValue={profile?.preferred_study_goal || ''}
            placeholder="e.g. Reach Band 7.5 for university admission"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="bio">Short introduction (optional)</Label>
          <Textarea
            id="bio"
            name="bio"
            defaultValue={profile?.bio || ''}
            placeholder="Write a short note about your IELTS journey..."
            maxLength={500}
          />
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isPending ? 'Saving changes...' : 'Save profile'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
