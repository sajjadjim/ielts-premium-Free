import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireUser() {
  const supabase = await createClient();
  if (!supabase) {
    redirect('/login?error=config_missing');
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  return { supabase, user, profile };
}

export async function requireAdmin() {
  const context = await requireUser();
  if (context.profile?.role !== 'admin') {
    redirect('/dashboard?error=unauthorized');
  }
  return context;
}
