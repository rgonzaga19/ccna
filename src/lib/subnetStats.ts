import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from './db';
import { studySessionSchema, type BlueprintVersion } from './schemas';
import type { SubnetSkillId } from './subnetting';

export interface SubnetSkillStat {
  attempts: number;
  correct: number;
  totalMs: number;
  bestStreak: number;
}

interface SubnetStatsState {
  stats: Partial<Record<SubnetSkillId, SubnetSkillStat>>;
  record: (skill: SubnetSkillId, correct: boolean, ms: number, streak: number) => void;
}

export const useSubnetStats = create<SubnetStatsState>()(
  persist(
    (set) => ({
      stats: {},
      record: (skill, correct, ms, streak) =>
        set((s) => {
          const prev = s.stats[skill] ?? { attempts: 0, correct: 0, totalMs: 0, bestStreak: 0 };
          return {
            stats: {
              ...s.stats,
              [skill]: {
                attempts: prev.attempts + 1,
                correct: prev.correct + (correct ? 1 : 0),
                totalMs: prev.totalMs + ms,
                bestStreak: Math.max(prev.bestStreak, correct ? streak : 0),
              },
            },
          };
        }),
    }),
    { name: 'ccna-reviewer-subnet-stats' },
  ),
);

export function accuracyPercent(stat: { attempts: number; correct: number }): number | null {
  return stat.attempts === 0 ? null : Math.round((stat.correct / stat.attempts) * 100);
}

export interface SaveSubnetSessionInput {
  id: string;
  blueprintVersion: BlueprintVersion;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  itemsAttempted: number;
  itemsCorrect: number;
  meta: { skills: string[] };
}

/** Save (or update) one subnetting session row so progress and analytics can use it later. */
export async function saveSubnetSession(input: SaveSubnetSessionInput): Promise<void> {
  const session = studySessionSchema.parse({
    id: input.id,
    kind: 'subnetting',
    blueprintVersion: input.blueprintVersion,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    durationMs: input.durationMs,
    itemsAttempted: input.itemsAttempted,
    itemsCorrect: input.itemsCorrect,
    meta: input.meta,
  });
  await db.sessions.put(session);
}
