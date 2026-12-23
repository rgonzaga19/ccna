/**
 * SM-2 style spaced-repetition scheduler.
 *
 * Ratings: again / hard / good / easy.
 * - again: lapse, reset interval, lower ease, show again in 10 minutes.
 * - hard: small interval growth, lower ease.
 * - good: standard SM-2 growth (1 day, 6 days, then interval * ease).
 * - easy: larger interval growth, raise ease.
 */

export type Rating = 'again' | 'hard' | 'good' | 'easy';
export const RATINGS: Rating[] = ['again', 'hard', 'good', 'easy'];

export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const LEECH_THRESHOLD = 4;
export const AGAIN_DELAY_MINUTES = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CardSchedule {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  /** ISO timestamp. A card is due when dueAt is on or before the end of today. */
  dueAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

export function newCardSchedule(now: Date): CardSchedule {
  return { ease: DEFAULT_EASE, intervalDays: 0, repetitions: 0, lapses: 0, dueAt: now.toISOString() };
}

export function scheduleCard(prev: CardSchedule | undefined, rating: Rating, now: Date): CardSchedule {
  const base = prev ?? newCardSchedule(now);
  let { ease, intervalDays, repetitions, lapses } = base;
  let due: Date;

  if (rating === 'again') {
    lapses += 1;
    repetitions = 0;
    intervalDays = 0;
    ease = Math.max(MIN_EASE, round2(ease - 0.2));
    due = new Date(now.getTime() + AGAIN_DELAY_MINUTES * 60_000);
  } else if (rating === 'hard') {
    ease = Math.max(MIN_EASE, round2(ease - 0.15));
    intervalDays =
      repetitions === 0 || intervalDays < 1
        ? 1
        : Math.max(intervalDays + 1, Math.round(intervalDays * 1.2));
    repetitions += 1;
    due = addDays(now, intervalDays);
  } else if (rating === 'good') {
    if (repetitions === 0 || intervalDays < 1) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * ease));
    repetitions += 1;
    due = addDays(now, intervalDays);
  } else {
    ease = round2(ease + 0.15);
    if (repetitions === 0 || intervalDays < 1) intervalDays = 4;
    else intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * ease * 1.3));
    repetitions += 1;
    due = addDays(now, intervalDays);
  }

  return { ease, intervalDays, repetitions, lapses, dueAt: due.toISOString() };
}

/** End of the current local day, in milliseconds. Cards due by then count as due today. */
export function endOfDay(now: Date): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** Start of the current local day, in milliseconds. */
export function startOfDay(now: Date): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function isDue(schedule: { dueAt?: string } | undefined, now: Date): boolean {
  if (!schedule?.dueAt) return false;
  const t = new Date(schedule.dueAt).getTime();
  return Number.isFinite(t) && t <= endOfDay(now);
}

export function isLeech(schedule: { lapses?: number } | undefined): boolean {
  return (schedule?.lapses ?? 0) >= LEECH_THRESHOLD;
}

/** Short text for the next interval shown on the rating buttons. */
export function formatInterval(schedule: { intervalDays: number; dueAt: string }, now: Date): string {
  if (schedule.intervalDays < 1) {
    const mins = Math.max(1, Math.round((new Date(schedule.dueAt).getTime() - now.getTime()) / 60_000));
    return `${mins} min`;
  }
  const d = schedule.intervalDays;
  if (d >= 60) {
    const months = Math.round(d / 30);
    return `${months} mo`;
  }
  return `${d} day${d === 1 ? '' : 's'}`;
}
