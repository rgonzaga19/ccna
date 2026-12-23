import type { Question } from './schemas';
import { getBlueprint } from './blueprints';
import { builtinQuestions, questionTopicTitle } from './questions';
import { hashSeed, mulberry32, shuffled } from './practiceGrading';

export type PracticeMode = 'topic' | 'domain' | 'weak' | 'mistakes' | 'quick5';

export const TOPIC_DRILL_SIZE = 10;
export const DOMAIN_DRILL_SIZE = 20;
export const WEAK_SPOT_SIZE = 10;
export const QUICK5_SIZE = 5;

export interface QuestionProgressEntry {
  topicId: string;
  attempts: number;
  correct: number;
  lastCorrect?: boolean;
  lastSeenAt?: string;
}

export type QuestionProgressMap = Record<string, QuestionProgressEntry>;

export interface TopicAccuracy {
  topicId: string;
  attempts: number;
  correct: number;
  accuracy: number;
}

/** Local calendar date in YYYY-MM-DD form (not UTC), so "daily" resets at local midnight. */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function rngFor(seed: string): () => number {
  return mulberry32(hashSeed(seed));
}

export function sampleQuestions(
  pool: Question[],
  count: number,
  rng: () => number = Math.random,
): Question[] {
  return shuffled(pool, rng).slice(0, count);
}

export function buildTopicDrill(
  topicId: string,
  questions: Question[] = builtinQuestions,
  rng: () => number = Math.random,
): Question[] {
  return sampleQuestions(
    questions.filter((q) => q.topicId === topicId),
    TOPIC_DRILL_SIZE,
    rng,
  );
}

export function buildDomainDrill(
  domainId: string,
  questions: Question[] = builtinQuestions,
  rng: () => number = Math.random,
): Question[] {
  return sampleQuestions(
    questions.filter((q) => q.topicId.split('.')[0] === domainId),
    DOMAIN_DRILL_SIZE,
    rng,
  );
}

/** Accuracy per topic, using only topics that have at least one attempt. */
export function topicAccuracy(entries: QuestionProgressMap, topicIds?: string[]): TopicAccuracy[] {
  const totals = new Map<string, { attempts: number; correct: number }>();
  for (const entry of Object.values(entries)) {
    if (entry.attempts <= 0) continue;
    const current = totals.get(entry.topicId) ?? { attempts: 0, correct: 0 };
    current.attempts += entry.attempts;
    current.correct += entry.correct;
    totals.set(entry.topicId, current);
  }
  const ids = topicIds ?? [...totals.keys()];
  return ids
    .filter((id) => totals.has(id))
    .map((topicId) => {
      const t = totals.get(topicId)!;
      return { topicId, attempts: t.attempts, correct: t.correct, accuracy: t.correct / t.attempts };
    });
}

/**
 * Picks questions from the topics where accuracy is lowest.
 * Fills from the worst topic first, then moves to the next worst if the set is still not full.
 * Returns an empty list until at least one question has been answered.
 */
export function selectWeakSpotQuestions(
  questions: Question[],
  entries: QuestionProgressMap,
  count: number = WEAK_SPOT_SIZE,
  rng: () => number = Math.random,
): Question[] {
  const byTopic = new Map<string, Question[]>();
  for (const q of questions) {
    const list = byTopic.get(q.topicId) ?? [];
    list.push(q);
    byTopic.set(q.topicId, list);
  }
  const ranked = topicAccuracy(entries)
    .filter((stats) => byTopic.has(stats.topicId))
    .sort(
      (a, b) =>
        a.accuracy - b.accuracy ||
        b.attempts - a.attempts ||
        a.topicId.localeCompare(b.topicId),
    );
  if (ranked.length === 0) return [];

  // Take questions from the weakest topic first, then the next weakest, until the set is full.
  const picked: Question[] = [];
  for (const stats of ranked) {
    if (picked.length >= count) break;
    const pool = shuffled(byTopic.get(stats.topicId)!, rng);
    for (const q of pool) {
      if (picked.length >= count) break;
      picked.push(q);
    }
  }
  return picked;
}

/** Questions whose most recent attempt was wrong, newest first. */
export function selectMistakeQuestions(
  questions: Question[],
  entries: QuestionProgressMap,
  limit: number = Number.POSITIVE_INFINITY,
): Question[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const wrong = Object.entries(entries)
    .filter(([, entry]) => entry.lastCorrect === false)
    .sort((a, b) => (b[1].lastSeenAt ?? '').localeCompare(a[1].lastSeenAt ?? ''));
  const out: Question[] = [];
  for (const [id] of wrong) {
    const q = byId.get(id);
    if (q) out.push(q);
    if (out.length >= limit) break;
  }
  return out;
}

/** Same 5 questions all day, then a new set the next local day. */
export function selectQuick5(
  questions: Question[],
  dateKey: string,
  rng?: () => number,
): Question[] {
  const rngFn = rng ?? rngFor(`quick5:${dateKey}`);
  return shuffled(questions, rngFn).slice(0, QUICK5_SIZE);
}

export interface PracticeRequest {
  mode: PracticeMode;
  topicId?: string;
  domainId?: string;
  entries?: QuestionProgressMap;
  date?: Date;
  questions?: Question[];
  rng?: () => number;
}

export interface PracticeSet {
  mode: PracticeMode;
  title: string;
  subtitle: string;
  questions: Question[];
}

export function buildPracticeSet(request: PracticeRequest): PracticeSet {
  const questions = request.questions ?? builtinQuestions;
  const entries = request.entries ?? {};
  const date = request.date ?? new Date();
  const dateKey = localDateKey(date);
  const rng = request.rng;
  const bp = getBlueprint('v2.0');

  switch (request.mode) {
    case 'topic': {
      const topicId = request.topicId ?? '';
      const picked = buildTopicDrill(topicId, questions, rng);
      return {
        mode: 'topic',
        title: `Topic ${topicId} drill`,
        subtitle: questionTopicTitle(bp, topicId),
        questions: picked,
      };
    }
    case 'domain': {
      const domainId = request.domainId ?? '';
      const domain = bp.domains.find((d) => d.id.split('.')[0] === domainId);
      return {
        mode: 'domain',
        title: `Domain ${domainId} drill`,
        subtitle: domain ? domain.name : `Domain ${domainId}`,
        questions: buildDomainDrill(domainId, questions, rng),
      };
    }
    case 'weak': {
      const picked = selectWeakSpotQuestions(questions, entries, WEAK_SPOT_SIZE, rng);
      return {
        mode: 'weak',
        title: 'Weak-spots drill',
        subtitle: 'Topics with your lowest accuracy come first.',
        questions: picked,
      };
    }
    case 'mistakes': {
      const picked = selectMistakeQuestions(questions, entries);
      return {
        mode: 'mistakes',
        title: 'Mistake review',
        subtitle: 'Only questions you got wrong on your latest try.',
        questions: picked,
      };
    }
    case 'quick5':
    default: {
      const picked = selectQuick5(questions, dateKey, rng);
      return {
        mode: 'quick5',
        title: `Quick 5 · ${dateKey}`,
        subtitle: 'Five mixed questions for today.',
        questions: picked,
      };
    }
  }
}
