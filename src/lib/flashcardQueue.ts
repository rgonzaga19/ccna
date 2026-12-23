import type { Flashcard } from './schemas';
import { endOfDay, isDue } from './sm2';

export interface QueueProgress {
  dueAt?: string;
  attempts?: number;
  introducedAt?: string;
}

export interface QueueOptions {
  /** User setting: maximum new cards to introduce per day. */
  newPerDay: number;
  /** How many new cards were already introduced today. */
  introducedToday: number;
  now: Date;
}

export interface QueueItem {
  card: Flashcard;
  isNew: boolean;
}

export interface QueueResult {
  /** Due cards (oldest due first), then new cards up to the daily cap. */
  items: QueueItem[];
  /** Reviewed cards that are due today. */
  dueCount: number;
  /** New cards added to this queue (already capped). */
  newCount: number;
  /** New cards left for today after this queue. */
  newRemaining: number;
}

/** Cards with at least one review are no longer new. */
export function isReviewed(progress: QueueProgress | undefined): boolean {
  return !!progress && (progress.attempts ?? 0) > 0 && !!progress.dueAt;
}

/** Counts progress rows whose first review happened on the same local day as `now`. */
export function countIntroducedToday(
  progress: Record<string, QueueProgress | undefined>,
  now: Date,
): number {
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = endOfDay(now);
  let count = 0;
  for (const entry of Object.values(progress)) {
    if (!entry?.introducedAt) continue;
    const t = new Date(entry.introducedAt).getTime();
    if (t >= dayStart.getTime() && t <= dayEnd) count += 1;
  }
  return count;
}

/**
 * Build a study queue.
 * 1. Reviewed cards due today, oldest due first.
 * 2. New cards (never reviewed), up to newPerDay minus cards already introduced today.
 */
export function buildQueue(
  cards: Flashcard[],
  progress: Record<string, QueueProgress | undefined>,
  options: QueueOptions,
): QueueResult {
  const now = options.now;
  const due: QueueItem[] = [];
  const fresh: Flashcard[] = [];

  for (const card of cards) {
    const p = progress[card.id];
    if (isReviewed(p)) {
      if (isDue(p, now)) due.push({ card, isNew: false });
    } else {
      fresh.push(card);
    }
  }

  due.sort((a, b) => {
    const ta = new Date(a.card && progress[a.card.id]?.dueAt ? (progress[a.card.id]?.dueAt as string) : 0).getTime();
    const tb = new Date(b.card && progress[b.card.id]?.dueAt ? (progress[b.card.id]?.dueAt as string) : 0).getTime();
    return ta - tb || a.card.id.localeCompare(b.card.id);
  });

  fresh.sort((a, b) => a.topicId.localeCompare(b.topicId, undefined, { numeric: true }) || a.id.localeCompare(b.id));
  const remaining = Math.max(0, options.newPerDay - options.introducedToday);
  const picked = fresh.slice(0, remaining).map((card) => ({ card, isNew: true }));

  return {
    items: [...due, ...picked],
    dueCount: due.length,
    newCount: picked.length,
    newRemaining: Math.max(0, remaining - picked.length),
  };
}
