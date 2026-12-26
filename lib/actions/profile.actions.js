'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/services/auth.service';
import { FIREBASE_TOKEN_COOKIE } from '@/lib/firebase/verify-token';
import { profileUpdateSchema, dailyGoalSchema } from '@/lib/utils/validation';

export async function signOutAction() {
  const cookieStore = await cookies();
  cookieStore.set(FIREBASE_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  redirect('/login');
}

export async function updateProfileAction(formData) {
  const { supabase, user } = await requireUser();

  const raw = {
    full_name: formData.get('full_name') || undefined,
    country: formData.get('country') || null,
    city: formData.get('city') || null,
    target_band: formData.get('target_band') || null,
    current_band: formData.get('current_band') || null,
    test_type: formData.get('test_type') || 'academic',
    target_exam_date: formData.get('target_exam_date') || null,
    preferred_study_goal: formData.get('preferred_study_goal') || null,
    bio: formData.get('bio') || null,
    daily_study_goal_minutes: formData.get('daily_study_goal_minutes') || 60,
    timezone: formData.get('timezone') || 'UTC',
  };

  const parsed = profileUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid profile fields.' };
  }

  const payload = {
    ...parsed.data,
    target_exam_date: parsed.data.target_exam_date || null,
    country: parsed.data.country || null,
    city: parsed.data.city || null,
    preferred_study_goal: parsed.data.preferred_study_goal || null,
    bio: parsed.data.bio || null,
  };

  const { error } = await supabase.from('profiles').update(payload).eq('id', user.id);
  if (error) return { ok: false, error: error.message || 'Could not update profile.' };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/profile');
  revalidatePath('/dashboard/settings');
  return { ok: true, message: 'Profile saved successfully.' };
}

export async function updateDailyGoalAction(minutes) {
  const { supabase, user } = await requireUser();

  const parsed = dailyGoalSchema.safeParse({ daily_study_goal_minutes: minutes });
  if (!parsed.success) {
    return { ok: false, error: 'Goal must be between 10 and 480 minutes.' };
  }

  const { error } = await supabase
    .from('profiles')
    .update({ daily_study_goal_minutes: parsed.data.daily_study_goal_minutes })
    .eq('id', user.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { ok: true };
}

export async function updateAvatarUrlAction(avatarUrl) {
  const { supabase, user } = await requireUser();

  if (typeof avatarUrl !== 'string' || !avatarUrl.startsWith('https://')) {
    return { ok: false, error: 'Invalid avatar URL.' };
  }

  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl })
    .eq('id', user.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/profile');
  return { ok: true };
}

export async function markNotificationReadAction(notificationId) {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', user.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/notifications');
  return { ok: true };
}

export async function markAllNotificationsReadAction() {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);

  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/notifications');
  return { ok: true };
}
