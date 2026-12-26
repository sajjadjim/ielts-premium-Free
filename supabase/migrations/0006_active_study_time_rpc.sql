-- =============================================================================
-- BandPath IELTS Practice Platform - Active Browser-Tab Study Time Tracker
-- Migration: 0006_active_study_time_rpc.sql
-- =============================================================================
-- Accurately tracks active visible browser time in seconds on daily_activity
-- without falsely creating completed test sessions or inflating streaks.
-- =============================================================================

ALTER TABLE public.daily_activity
  ADD COLUMN IF NOT EXISTS total_study_seconds INTEGER NOT NULL DEFAULT 0 CHECK (total_study_seconds >= 0);

-- Backfill existing minutes into seconds cleanly
UPDATE public.daily_activity
SET total_study_seconds = total_study_minutes * 60
WHERE total_study_seconds = 0 AND total_study_minutes > 0;

CREATE OR REPLACE FUNCTION public.record_active_study_time(p_seconds INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id TEXT := public.current_user_id();
  v_clamped_seconds INTEGER := LEAST(120, GREATEST(0, COALESCE(p_seconds, 0)));
  v_tz TEXT;
  v_local_date DATE;
  v_new_total_seconds INTEGER;
  v_new_total_minutes INTEGER;
  v_goal_minutes INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_clamped_seconds <= 0 THEN
    RETURN jsonb_build_object('ok', TRUE, 'added_seconds', 0);
  END IF;

  SELECT COALESCE(NULLIF(timezone, ''), 'UTC'), COALESCE(daily_study_goal_minutes, 60)
    INTO v_tz, v_goal_minutes
  FROM public.profiles
  WHERE id = v_user_id;

  v_local_date := (NOW() AT TIME ZONE COALESCE(v_tz, 'UTC'))::DATE;

  INSERT INTO public.daily_activity (
    user_id,
    activity_date,
    total_study_seconds,
    total_study_minutes,
    total_sessions
  )
  VALUES (
    v_user_id,
    v_local_date,
    v_clamped_seconds,
    FLOOR(v_clamped_seconds::NUMERIC / 60.0)::INTEGER,
    0
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE
    SET total_study_seconds = public.daily_activity.total_study_seconds + v_clamped_seconds,
        total_study_minutes = FLOOR((public.daily_activity.total_study_seconds + v_clamped_seconds)::NUMERIC / 60.0)::INTEGER,
        updated_at = NOW()
  RETURNING total_study_seconds, total_study_minutes INTO v_new_total_seconds, v_new_total_minutes;

  -- Award daily XP bonuses when active study time crosses thresholds
  IF v_new_total_minutes >= 30 THEN
    PERFORM public.award_xp_internal(v_user_id, 'study_30_minutes', v_local_date::TEXT);
  END IF;

  IF v_new_total_minutes >= COALESCE(v_goal_minutes, 60) THEN
    IF public.award_xp_internal(v_user_id, 'daily_goal_met', v_local_date::TEXT) > 0 THEN
      INSERT INTO public.notifications (user_id, title, message, notification_type, action_url)
      VALUES (
        v_user_id,
        'Daily Study Goal Achieved!',
        format('Great work hitting your %s-minute active study target today.', COALESCE(v_goal_minutes, 60)),
        'goal',
        '/dashboard'
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'added_seconds', v_clamped_seconds,
    'total_study_seconds', v_new_total_seconds,
    'total_study_minutes', v_new_total_minutes,
    'activity_date', v_local_date
  );
END;
$$;
