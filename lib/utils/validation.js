import { z } from 'zod';

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(1, 'Name cannot be empty').max(100).optional(),
  country: z.string().trim().max(80).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  target_band: z.coerce.number().min(1).max(9).optional().nullable(),
  current_band: z.coerce.number().min(1).max(9).optional().nullable(),
  test_type: z.enum(['academic', 'general_training']).default('academic'),
  target_exam_date: z.string().optional().nullable(),
  preferred_study_goal: z.string().trim().max(200).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
  daily_study_goal_minutes: z.coerce.number().int().min(10).max(480).default(60),
  timezone: z.string().trim().min(1).max(64).default('UTC'),
});

export const dailyGoalSchema = z.object({
  daily_study_goal_minutes: z.coerce.number().int().min(10).max(480),
});
