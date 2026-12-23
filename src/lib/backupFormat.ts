import { z } from 'zod';
import { localDateKey } from './practiceEngine';
import {
  flashcardSchema,
  questionReportSchema,
  studySessionSchema,
  userProgressSchema,
} from './schemas';

export const BACKUP_APP = 'ccna-reviewer';
export const BACKUP_VERSION = 1;

export const backupDataSchema = z.object({
  settings: z.unknown().optional(),
  subnetStats: z.unknown().optional(),
  progress: z.array(userProgressSchema),
  sessions: z.array(studySessionSchema),
  customCards: z.array(flashcardSchema),
  questionReports: z.array(questionReportSchema),
});

export const backupFileSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  data: backupDataSchema,
});

export type BackupFile = z.infer<typeof backupFileSchema>;

export function backupFileName(now: Date = new Date()): string {
  return `ccna-reviewer-backup-${localDateKey(now)}.json`;
}

export type ParseBackupResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

export function parseBackup(json: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  const parsed = backupFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: 'This is not a CCNA Reviewer backup file, or it is from a different version.' };
  }
  return { ok: true, backup: parsed.data };
}

export interface BackupSummary {
  progress: number;
  sessions: number;
  customCards: number;
  questionReports: number;
  hasSettings: boolean;
}

export function summarizeBackup(backup: BackupFile): BackupSummary {
  return {
    progress: backup.data.progress.length,
    sessions: backup.data.sessions.length,
    customCards: backup.data.customCards.length,
    questionReports: backup.data.questionReports.length,
    hasSettings: backup.data.settings !== undefined && backup.data.settings !== null,
  };
}
