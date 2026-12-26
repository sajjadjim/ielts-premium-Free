export const APP_NAME = 'BandPath';
export const APP_TAGLINE = 'Structured, free IELTS preparation for Reading & Writing';

/**
 * Central module registry so Listening and Speaking can be activated later
 * without changing dashboard or navigation architecture.
 */
export const LEARNING_MODULES = [
  {
    id: 'reading',
    title: 'IELTS Reading',
    shortTitle: 'Reading',
    href: '/dashboard/reading',
    description:
      'Practice Academic Reading passages with timed tests, 14 question types, text highlighting, and detailed answer explanations.',
    status: 'active',
    color: 'blue',
    badge: 'Live',
  },
  {
    id: 'writing',
    title: 'IELTS Writing',
    shortTitle: 'Writing',
    href: '/dashboard/writing',
    description:
      'Draft Academic & General Training Task 1 and Task 2 responses with live word counts, autosave, and 4-criterion rubric feedback.',
    status: 'active',
    color: 'purple',
    badge: 'Live',
  },
  {
    id: 'listening',
    title: 'IELTS Listening',
    shortTitle: 'Listening',
    href: '/dashboard/listening',
    description:
      'Audio-guided 4-section practice tests with form completion, map labeling, and automatic band conversion.',
    status: 'coming_soon',
    color: 'teal',
    badge: 'Coming Soon',
  },
  {
    id: 'speaking',
    title: 'IELTS Speaking',
    shortTitle: 'Speaking',
    href: '/dashboard/speaking',
    description:
      'Part 1, 2, and 3 cue cards, preparation timers, audio recording, and fluency & pronunciation evaluation.',
    status: 'coming_soon',
    color: 'amber',
    badge: 'Coming Soon',
  },
];

export const READING_QUESTION_TYPES = [
  { id: 'multiple_choice', label: 'Multiple Choice' },
  { id: 'true_false_not_given', label: 'True / False / Not Given' },
  { id: 'yes_no_not_given', label: 'Yes / No / Not Given' },
  { id: 'matching_headings', label: 'Matching Headings' },
  { id: 'matching_information', label: 'Matching Information' },
  { id: 'matching_features', label: 'Matching Features' },
  { id: 'matching_sentence_endings', label: 'Matching Sentence Endings' },
  { id: 'sentence_completion', label: 'Sentence Completion' },
  { id: 'summary_completion', label: 'Summary Completion' },
  { id: 'note_completion', label: 'Note Completion' },
  { id: 'table_completion', label: 'Table Completion' },
  { id: 'flowchart_completion', label: 'Flow-chart Completion' },
  { id: 'diagram_label_completion', label: 'Diagram Label Completion' },
  { id: 'short_answer', label: 'Short Answer Questions' },
];

export const USER_LEVELS = [
  { level: 1, title: 'Beginner', minXp: 0 },
  { level: 2, title: 'Learner', minXp: 150 },
  { level: 3, title: 'Dedicated Student', minXp: 400 },
  { level: 4, title: 'IELTS Explorer', minXp: 800 },
  { level: 5, title: 'IELTS Achiever', minXp: 1400 },
  { level: 6, title: 'IELTS Champion', minXp: 2200 },
];

export function getLevelInfo(totalXp = 0) {
  const xp = Math.max(0, Number(totalXp) || 0);
  let current = USER_LEVELS[0];
  let next = USER_LEVELS[1] || null;

  for (let i = 0; i < USER_LEVELS.length; i++) {
    if (xp >= USER_LEVELS[i].minXp) {
      current = USER_LEVELS[i];
      next = USER_LEVELS[i + 1] || null;
    }
  }

  const xpIntoLevel = xp - current.minXp;
  const xpForNext = next ? next.minXp - current.minXp : 0;
  const progressPercent = next ? Math.min(100, Math.round((xpIntoLevel / xpForNext) * 100)) : 100;

  return {
    level: current.level,
    title: current.title,
    totalXp: xp,
    nextLevel: next,
    xpToNextLevel: next ? Math.max(0, next.minXp - xp) : 0,
    progressPercent,
  };
}
