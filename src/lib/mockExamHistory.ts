import { db } from './db';
import { studySessionSchema, type BlueprintVersion, type StudySession } from './schemas';
import type { AttemptLike, MockAttemptMeta } from './mockExam';

export interface SaveMockAttemptInput {
  id: string;
  blueprintVersion: BlueprintVersion;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  itemsAttempted: number;
  itemsCorrect: number;
  meta: MockAttemptMeta;
}

export async function saveMockAttempt(input: SaveMockAttemptInput): Promise<StudySession> {
  const session = studySessionSchema.parse({
    id: input.id,
    kind: 'mock',
    blueprintVersion: input.blueprintVersion,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    durationMs: input.durationMs,
    itemsAttempted: input.itemsAttempted,
    itemsCorrect: input.itemsCorrect,
    meta: input.meta as unknown as Record<string, unknown>,
  });
  await db.sessions.put(session);
  return session;
}

export async function getMockAttempt(id: string): Promise<StudySession | undefined> {
  return db.sessions.get(id);
}

/** Every saved mock attempt, newest first. */
export async function listMockAttempts(): Promise<StudySession[]> {
  const rows = await db.sessions.where('kind').equals('mock').toArray();
  return rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function readMockMeta(session: StudySession): MockAttemptMeta | null {
  const meta = session.meta;
  if (!meta) return null;
  if (!Array.isArray(meta.questionIds) || typeof meta.length !== 'string') return null;
  if (typeof meta.responses !== 'object' || meta.responses === null) return null;
  return meta as unknown as MockAttemptMeta;
}

/** Attempts in the shape needed for the anti-repeat rule, newest first. */
export async function recentMockAttempts(count = 2): Promise<AttemptLike[]> {
  const attempts = await listMockAttempts();
  const out: AttemptLike[] = [];
  for (const session of attempts.slice(0, count)) {
    const meta = readMockMeta(session);
    if (meta) out.push({ startedAt: session.startedAt, questionIds: meta.questionIds });
  }
  return out;
}

export async function clearMockAttempts(): Promise<void> {
  await db.sessions.where('kind').equals('mock').delete();
}
