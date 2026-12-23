import type { BlueprintVersion } from './schemas';

export const V1_1_LAST_EXAM_DATE = '2027-02-02';
export const V2_0_FIRST_EXAM_DATE = '2027-02-03';

/** Number of calendar days from `now` (local date) to `dateStr` (YYYY-MM-DD). */
export function daysUntilDate(dateStr: string, now: Date = new Date()): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** True when the YYYY-MM-DD date is on or after the reference YYYY-MM-DD date. */
export function isDateOnOrAfter(dateStr: string, reference: string): boolean {
  return dateStr >= reference;
}

/** True when v1.1 is selected but the exam date falls on or after the v2.0 start date. */
export function needsV11Warning(version: BlueprintVersion, examDate: string | null): boolean {
  if (version !== 'v1.1' || !examDate) return false;
  return isDateOnOrAfter(examDate, V2_0_FIRST_EXAM_DATE);
}

export type CountdownState =
  | { kind: 'no-date' }
  | { kind: 'past' }
  | { kind: 'today' }
  | { kind: 'future'; days: number };

export function countdownState(examDate: string | null, now: Date = new Date()): CountdownState {
  if (!examDate) return { kind: 'no-date' };
  const days = daysUntilDate(examDate, now);
  if (days < 0) return { kind: 'past' };
  if (days === 0) return { kind: 'today' };
  return { kind: 'future', days };
}
