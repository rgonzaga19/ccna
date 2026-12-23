import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BlueprintVersion } from './schemas';
import {
  DEFAULT_FULL_EXAM_QUESTIONS,
  DEFAULT_TARGET_SCORE,
  clampFullLength,
  clampTargetScore,
} from './mockExam';

export interface SettingsState {
  /** v2.0 is the default at launch (first exam date Feb 3, 2027). */
  blueprintVersion: BlueprintVersion;
  /** YYYY-MM-DD or null when not set. */
  examDate: string | null;
  /** Maximum new flashcards introduced per day (default 15). */
  newCardsPerDay: number;
  /** Number of questions in a Full mock exam (default 100). */
  mockFullLength: number;
  /** Mock exam target score in percent (default 80). */
  mockTargetScore: number;
  /** Study planner: hours of study per week (default 7). */
  weeklyHours: number;
  /** Date (YYYY-MM-DD) the planner started; used to detect missed days. */
  plannerStartDate: string | null;
  /** Opt-in daily review reminder (local notification). */
  reminderEnabled: boolean;
  /** Local time for the daily reminder in HH:MM form. */
  reminderTime: string;
  setBlueprintVersion: (version: BlueprintVersion) => void;
  setExamDate: (date: string | null) => void;
  setNewCardsPerDay: (count: number) => void;
  setMockFullLength: (count: number) => void;
  setMockTargetScore: (score: number) => void;
  setWeeklyHours: (hours: number) => void;
  setPlannerStartDate: (date: string | null) => void;
  setReminderEnabled: (enabled: boolean) => void;
  setReminderTime: (time: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      blueprintVersion: 'v2.0',
      examDate: null,
      newCardsPerDay: 15,
      mockFullLength: DEFAULT_FULL_EXAM_QUESTIONS,
      mockTargetScore: DEFAULT_TARGET_SCORE,
      weeklyHours: 7,
      plannerStartDate: null,
      reminderEnabled: false,
      reminderTime: '19:00',
      setBlueprintVersion: (blueprintVersion) => set({ blueprintVersion }),
      setExamDate: (examDate) => set({ examDate }),
      setNewCardsPerDay: (count) =>
        set({ newCardsPerDay: Math.max(0, Math.min(200, Math.floor(Number.isFinite(count) ? count : 15))) }),
      setMockFullLength: (count) => set({ mockFullLength: clampFullLength(count) }),
      setMockTargetScore: (score) => set({ mockTargetScore: clampTargetScore(score) }),
      setWeeklyHours: (hours) =>
        set({ weeklyHours: Math.max(1, Math.min(80, Math.round((Number.isFinite(hours) ? hours : 7) * 2) / 2)) }),
      setPlannerStartDate: (plannerStartDate) => set({ plannerStartDate }),
      setReminderEnabled: (reminderEnabled) => set({ reminderEnabled }),
      setReminderTime: (reminderTime) => set({ reminderTime: /^\d{2}:\d{2}$/.test(reminderTime) ? reminderTime : '19:00' }),
    }),
    {
      name: 'ccna-reviewer-settings',
      // Older saved settings may not have newCardsPerDay; keep the default in that case.
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<SettingsState>) }),
    },
  ),
);
