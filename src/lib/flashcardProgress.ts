import { create } from 'zustand';
import { db } from './db';
import type { UserProgress, WhyMissed } from './schemas';
import { DEFAULT_EASE, scheduleCard, type CardSchedule, type Rating } from './sm2';

export interface CardProgressEntry extends CardSchedule {
  attempts: number;
  correct: number;
  bookmarked: boolean;
  whyMissed?: WhyMissed;
  whyMissedNote?: string;
  introducedAt?: string;
  lastSeenAt?: string;
}

interface FlashcardProgressState {
  loaded: boolean;
  entries: Record<string, CardProgressEntry>;
  load: () => Promise<void>;
  review: (cardId: string, topicId: string, rating: Rating, now?: Date) => Promise<CardSchedule>;
  setBookmarked: (cardId: string, topicId: string, bookmarked: boolean) => Promise<void>;
  setWhyMissed: (
    cardId: string,
    topicId: string,
    whyMissed: WhyMissed | undefined,
    note?: string,
  ) => Promise<void>;
}

function rowId(cardId: string): string {
  return `flashcard:${cardId}`;
}

let loadPromise: Promise<void> | null = null;

function toEntry(row: UserProgress): CardProgressEntry {
  return {
    ease: row.ease ?? DEFAULT_EASE,
    intervalDays: row.intervalDays ?? 0,
    repetitions: row.repetitions ?? 0,
    lapses: row.lapses ?? 0,
    dueAt: row.dueAt ?? '',
    attempts: row.attempts,
    correct: row.correct,
    bookmarked: row.bookmarked,
    whyMissed: row.whyMissed,
    whyMissedNote: row.whyMissedNote,
    introducedAt: row.introducedAt,
    lastSeenAt: row.lastSeenAt,
  };
}

function baseRow(cardId: string, topicId: string, existing?: UserProgress): UserProgress {
  return (
    existing ?? {
      id: rowId(cardId),
      kind: 'flashcard' as const,
      itemId: cardId,
      topicId,
      attempts: 0,
      correct: 0,
      bookmarked: false,
      completed: false,
    }
  );
}

export const useFlashcardProgress = create<FlashcardProgressState>()((set, get) => ({
  loaded: false,
  entries: {},
  load: () => {
    if (get().loaded) return Promise.resolve();
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const rows = await db.progress.where('kind').equals('flashcard').toArray();
        const entries: Record<string, CardProgressEntry> = {};
        for (const row of rows) entries[row.itemId] = toEntry(row);
        set({ entries, loaded: true });
      } catch {
        set({ loaded: true });
      }
    })();
    return loadPromise;
  },
  review: async (cardId, topicId, rating, now = new Date()) => {
    const existing = await db.progress.get(rowId(cardId));
    const prev: CardSchedule | undefined =
      existing && existing.attempts > 0 && existing.dueAt
        ? {
            ease: existing.ease ?? DEFAULT_EASE,
            intervalDays: existing.intervalDays ?? 0,
            repetitions: existing.repetitions ?? 0,
            lapses: existing.lapses ?? 0,
            dueAt: existing.dueAt,
          }
        : undefined;
    const next = scheduleCard(prev, rating, now);
    const row: UserProgress = {
      ...baseRow(cardId, topicId, existing),
      attempts: (existing?.attempts ?? 0) + 1,
      correct: (existing?.correct ?? 0) + (rating === 'good' || rating === 'easy' ? 1 : 0),
      ease: next.ease,
      intervalDays: next.intervalDays,
      repetitions: next.repetitions,
      lapses: next.lapses,
      dueAt: next.dueAt,
      introducedAt: existing?.introducedAt ?? now.toISOString(),
      lastSeenAt: now.toISOString(),
    };
    await db.progress.put(row);
    set((s) => ({ entries: { ...s.entries, [cardId]: toEntry(row) } }));
    return next;
  },
  setBookmarked: async (cardId, topicId, bookmarked) => {
    const existing = await db.progress.get(rowId(cardId));
    const row: UserProgress = { ...baseRow(cardId, topicId, existing), bookmarked };
    await db.progress.put(row);
    set((s) => ({ entries: { ...s.entries, [cardId]: toEntry(row) } }));
  },
  setWhyMissed: async (cardId, topicId, whyMissed, note) => {
    const existing = await db.progress.get(rowId(cardId));
    const row: UserProgress = {
      ...baseRow(cardId, topicId, existing),
      whyMissed,
      whyMissedNote: note && note.trim() ? note.trim() : undefined,
    };
    await db.progress.put(row);
    set((s) => ({ entries: { ...s.entries, [cardId]: toEntry(row) } }));
  },
}));
