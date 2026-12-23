import { db } from './db';
import type { StudySession, UserProgress } from './schemas';

export interface ProgressData {
  progress: UserProgress[];
  sessions: StudySession[];
}

/** Every stored progress row and study session. All local. */
export async function loadProgressData(): Promise<ProgressData> {
  const [progress, sessions] = await Promise.all([db.progress.toArray(), db.sessions.toArray()]);
  return { progress, sessions };
}
