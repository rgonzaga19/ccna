import { create } from 'zustand';
import { db } from './db';
import type { UserProgress } from './schemas';

export interface LessonProgressEntry {
  completed: boolean;
  bookmarked: boolean;
  notes: string;
}

interface LessonProgressState {
  loaded: boolean;
  entries: Record<string, LessonProgressEntry>;
  load: () => Promise<void>;
  setCompleted: (lessonId: string, topicId: string, completed: boolean) => Promise<void>;
  setBookmarked: (lessonId: string, topicId: string, bookmarked: boolean) => Promise<void>;
  setNotes: (lessonId: string, topicId: string, notes: string) => Promise<void>;
}

function rowId(lessonId: string): string {
  return `lesson:${lessonId}`;
}

let loadPromise: Promise<void> | null = null;

async function upsert(
  lessonId: string,
  topicId: string,
  patch: Partial<Pick<LessonProgressEntry, 'completed' | 'bookmarked' | 'notes'>>,
): Promise<UserProgress> {
  const id = rowId(lessonId);
  const existing = await db.progress.get(id);
  const row: UserProgress = {
    id,
    kind: 'lesson',
    itemId: lessonId,
    topicId,
    attempts: 0,
    correct: 0,
    bookmarked: false,
    completed: false,
    notes: '',
    ...existing,
    ...patch,
  };
  await db.progress.put(row);
  return row;
}

export const useLessonProgress = create<LessonProgressState>()((set, get) => ({
  loaded: false,
  entries: {},
  load: () => {
    if (get().loaded) return Promise.resolve();
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const rows = await db.progress.where('kind').equals('lesson').toArray();
        const entries: Record<string, LessonProgressEntry> = {};
        for (const row of rows) {
          entries[row.itemId] = {
            completed: row.completed ?? false,
            bookmarked: row.bookmarked ?? false,
            notes: row.notes ?? '',
          };
        }
        set({ entries, loaded: true });
      } catch {
        set({ loaded: true });
      }
    })();
    return loadPromise;
  },
  setCompleted: async (lessonId, topicId, completed) => {
    const row = await upsert(lessonId, topicId, { completed });
    set((s) => ({
      entries: {
        ...s.entries,
        [lessonId]: { completed: row.completed, bookmarked: row.bookmarked, notes: row.notes ?? '' },
      },
    }));
  },
  setBookmarked: async (lessonId, topicId, bookmarked) => {
    const row = await upsert(lessonId, topicId, { bookmarked });
    set((s) => ({
      entries: {
        ...s.entries,
        [lessonId]: { completed: row.completed, bookmarked: row.bookmarked, notes: row.notes ?? '' },
      },
    }));
  },
  setNotes: async (lessonId, topicId, notes) => {
    const row = await upsert(lessonId, topicId, { notes });
    set((s) => ({
      entries: {
        ...s.entries,
        [lessonId]: { completed: row.completed, bookmarked: row.bookmarked, notes: row.notes ?? '' },
      },
    }));
  },
}));
