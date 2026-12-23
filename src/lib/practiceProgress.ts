import { create } from 'zustand';
import { db } from './db';
import {
  questionReportSchema,
  studySessionSchema,
  type BlueprintVersion,
  type Confidence,
  type StudySession,
  type UserProgress,
  type WhyMissed,
} from './schemas';
import type { PracticeMode, QuestionProgressEntry, QuestionProgressMap } from './practiceEngine';

interface PracticeProgressState {
  loaded: boolean;
  entries: QuestionProgressMap;
  quick5LastDate: string | null;
  load: () => Promise<void>;
  recordAnswer: (
    questionId: string,
    topicId: string,
    correct: boolean,
    confidence?: Confidence,
    now?: Date,
  ) => Promise<void>;
  saveSession: (input: SavePracticeSessionInput) => Promise<StudySession>;
  reportError: (questionId: string, reason: string) => Promise<void>;
  setWhyMissed: (questionId: string, topicId: string, whyMissed: WhyMissed, note?: string) => Promise<void>;
}

export interface SavePracticeSessionInput {
  mode: PracticeMode;
  blueprintVersion: BlueprintVersion;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  questionIds: string[];
  itemsAttempted: number;
  itemsCorrect: number;
  meta?: Record<string, unknown>;
}

function rowId(questionId: string): string {
  return `question:${questionId}`;
}

function toEntry(row: UserProgress): QuestionProgressEntry {
  return {
    topicId: row.topicId,
    attempts: row.attempts,
    correct: row.correct,
    lastCorrect: row.lastCorrect,
    lastSeenAt: row.lastSeenAt,
  };
}

let loadPromise: Promise<void> | null = null;

export const usePracticeProgress = create<PracticeProgressState>()((set) => ({
  loaded: false,
  entries: {},
  quick5LastDate: null,
  load: () => {
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const [rows, sessions] = await Promise.all([
          db.progress.where('kind').equals('question').toArray(),
          db.sessions.where('kind').equals('practice').toArray(),
        ]);
        const entries: QuestionProgressMap = {};
        for (const row of rows) entries[row.itemId] = toEntry(row);
        let quick5LastDate: string | null = null;
        for (const session of sessions) {
          const meta = session.meta;
          if (meta && meta.mode === 'quick5' && typeof meta.date === 'string') {
            if (!quick5LastDate || meta.date > quick5LastDate) quick5LastDate = meta.date;
          }
        }
        set({ entries, quick5LastDate, loaded: true });
      } catch {
        set({ loaded: true });
      }
    })();
    return loadPromise;
  },
  recordAnswer: async (questionId, topicId, correct, confidence, now = new Date()) => {
    const existing = await db.progress.get(rowId(questionId));
    const row: UserProgress = {
      id: rowId(questionId),
      kind: 'question',
      itemId: questionId,
      topicId,
      attempts: (existing?.attempts ?? 0) + 1,
      correct: (existing?.correct ?? 0) + (correct ? 1 : 0),
      lastSeenAt: now.toISOString(),
      bookmarked: existing?.bookmarked ?? false,
      completed: existing?.completed ?? false,
      lastCorrect: correct,
      confidence: confidence ?? existing?.confidence,
    };
    await db.progress.put(row);
    set((s) => ({ entries: { ...s.entries, [questionId]: toEntry(row) } }));
  },
  saveSession: async (input) => {
    const session = studySessionSchema.parse({
      id: `practice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'practice',
      blueprintVersion: input.blueprintVersion,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      itemsAttempted: input.itemsAttempted,
      itemsCorrect: input.itemsCorrect,
      durationMs: input.durationMs,
      meta: {
        ...input.meta,
        mode: input.mode,
        questionIds: input.questionIds,
      },
    });
    await db.sessions.put(session);
    if (input.mode === 'quick5' && typeof session.meta?.date === 'string') {
      const date = session.meta.date;
      set((s) => ({ quick5LastDate: !s.quick5LastDate || date > s.quick5LastDate ? date : s.quick5LastDate }));
    }
    return session;
  },
  reportError: async (questionId, reason) => {
    const trimmed = reason.trim();
    const report = questionReportSchema.parse({
      id: `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      questionId,
      reason: trimmed === '' ? 'No detail given' : trimmed,
      createdAt: new Date().toISOString(),
    });
    await db.questionReports.put(report);
  },
  setWhyMissed: async (questionId, topicId, whyMissed, note) => {
    const existing = await db.progress.get(rowId(questionId));
    const trimmed = note?.trim();
    const row: UserProgress = {
      id: rowId(questionId),
      kind: 'question',
      itemId: questionId,
      topicId,
      attempts: existing?.attempts ?? 0,
      correct: existing?.correct ?? 0,
      bookmarked: existing?.bookmarked ?? false,
      completed: existing?.completed ?? false,
      ...existing,
      whyMissed,
      whyMissedNote: trimmed ? trimmed : undefined,
    };
    await db.progress.put(row);
  },
}));
