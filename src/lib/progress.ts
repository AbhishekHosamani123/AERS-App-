/** The student's real journey progress: one place for the starting point and the totals shown around the app. */
import { BRAND } from '../branding/brand';

export const TOTAL_LEVELS = 24;
const KEY = 'aers_journey_progress_v4';

export interface JourneyProgress {
  completedLevels: number[];
  levelStars: Record<number, number>;
  currentLevel: number;
  passportUnlocked: boolean;
  soundEnabled: boolean;
  learnerName: string;
}

/** A new student starts at Level 1 with nothing completed. */
export const newJourney = (): JourneyProgress => ({
  completedLevels: [],
  levelStars: {},
  currentLevel: 1,
  passportUnlocked: false,
  soundEnabled: true,
  learnerName: 'Student',
});

export function readJourney(): JourneyProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...newJourney(), ...JSON.parse(raw) };
  } catch { /* unreadable storage: start fresh */ }
  return newJourney();
}

/** Share of the 24 levels finished, 0-100. */
export function readinessPct(): number {
  if (BRAND.SHOW_SAMPLE_CONTENT) return 78;
  return Math.round((readJourney().completedLevels.length / TOTAL_LEVELS) * 100);
}

/** Stars come from the student's best quiz score. */
export const starsForQuiz = (best: number) => (best >= 90 ? 3 : best >= 75 ? 2 : 1);

/** Empties an example worksheet, keeping its shape, so students write their own answers. */
export function startingWorksheet<T>(example: T): T {
  if (BRAND.SHOW_SAMPLE_CONTENT) return example;
  const empty = (v: unknown, key = ''): unknown => {
    if (typeof v === 'string') return '';
    if (typeof v === 'number') return key === 'selectedSummary' ? v : 0;
    if (typeof v === 'boolean') return false;
    if (Array.isArray(v)) return typeof v[0] === 'string' && !/bullets/i.test(key) ? [] : v.map((x) => empty(x, key));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, empty(x, k)]));
    return v;
  };
  return empty(example) as T;
}
