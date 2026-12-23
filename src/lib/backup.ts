import { db } from './db';
import { BACKUP_APP, BACKUP_VERSION, backupFileName, type BackupFile } from './backupFormat';

export const SETTINGS_STORAGE_KEY = 'ccna-reviewer-settings';
export const SUBNET_STATS_STORAGE_KEY = 'ccna-reviewer-subnet-stats';

function readLocalJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    if (value === undefined || value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or blocked localStorage must not break the restore of IndexedDB data.
  }
}

/** Collects all local study data into one JSON object. Nothing leaves this device. */
export async function createBackup(): Promise<BackupFile> {
  const [progress, sessions, customCards, questionReports] = await Promise.all([
    db.progress.toArray(),
    db.sessions.toArray(),
    db.customCards.toArray(),
    db.questionReports.toArray(),
  ]);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: readLocalJson(SETTINGS_STORAGE_KEY),
      subnetStats: readLocalJson(SUBNET_STATS_STORAGE_KEY),
      progress,
      sessions,
      customCards,
      questionReports,
    },
  };
}

/** Replaces all local study data with the backup contents. */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await db.transaction('rw', [db.progress, db.sessions, db.customCards, db.questionReports], async () => {
    await Promise.all([
      db.progress.clear(),
      db.sessions.clear(),
      db.customCards.clear(),
      db.questionReports.clear(),
    ]);
    if (backup.data.progress.length > 0) await db.progress.bulkPut(backup.data.progress);
    if (backup.data.sessions.length > 0) await db.sessions.bulkPut(backup.data.sessions);
    if (backup.data.customCards.length > 0) await db.customCards.bulkPut(backup.data.customCards);
    if (backup.data.questionReports.length > 0) await db.questionReports.bulkPut(backup.data.questionReports);
  });
  writeLocalJson(SETTINGS_STORAGE_KEY, backup.data.settings);
  writeLocalJson(SUBNET_STATS_STORAGE_KEY, backup.data.subnetStats);
}

export function downloadBackup(backup: BackupFile): void {
  const text = JSON.stringify(backup, null, 2);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = backupFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
