import { topicWeightShares } from './blueprints';
import { lessonForTopic } from './lessons';
import { localDateKey, TOPIC_DRILL_SIZE } from './practiceEngine';
import type { Blueprint, StudySession, UserProgress, WhyMissed } from './schemas';

const DAY_MS = 86_400_000;

export const WHY_MISSED_ORDER: WhyMissed[] = ['misread', 'knowledge-gap', 'confusion'];

export const WHY_MISSED_LABELS: Record<WhyMissed, string> = {
  misread: 'Misread',
  'knowledge-gap': 'Knowledge gap',
  confusion: 'Confusion',
};

/** Rolls a topic or subtopic ID up to its top-level blueprint topic (for example 1.5.c -> 1.5). */
export function topTopicId(topicId: string, bp: Blueprint): string {
  if (bp.topics.some((t) => t.id === topicId)) return topicId;
  const parts = topicId.split('.');
  const top = `${parts[0]}.${parts[1] ?? ''}`;
  return bp.topics.some((t) => t.id === top) ? top : topicId;
}

export function formatDuration(ms: number): string {
  const totalMin = Math.floor(Math.max(0, ms) / 60_000);
  if (totalMin < 1) return '0 min';
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export type HeatLevel = 'none' | 'weak' | 'ok' | 'strong';

export function heatLevel(accuracy: number | null): HeatLevel {
  if (accuracy === null) return 'none';
  if (accuracy >= 80) return 'strong';
  if (accuracy >= 60) return 'ok';
  return 'weak';
}

export interface DomainStat {
  domainId: string;
  name: string;
  weight: number;
  attempts: number;
  correct: number;
  accuracy: number | null;
  /** accuracy * weight / 100, in points; null when the domain has no answers. */
  weightedPoints: number | null;
}

export interface TopicStat {
  topicId: string;
  title: string;
  domainId: string;
  domainWeight: number;
  /** Effective weight: domain weight split across its topics. */
  weightShare: number;
  attempts: number;
  correct: number;
  accuracy: number | null;
  level: HeatLevel;
  lastSeenAt: string | null;
}

export interface DailyActivity {
  date: string;
  attempted: number;
  correct: number;
  accuracy: number | null;
}

export interface LatestMock {
  id: string;
  startedAt: string;
  readiness: number;
  total: number;
  correct: number;
}

export interface DashboardStats {
  readiness: number | null;
  domains: DomainStat[];
  topics: TopicStat[];
  streak: number;
  timeStudiedMs: number;
  questionsAnswered: number;
  questionsTried: number;
  accuracy: number | null;
  latestMock: LatestMock | null;
  trend7: DailyActivity[];
  trend30: DailyActivity[];
  cardsReviewed: number;
  cardsStudied: number;
  retentionRate: number | null;
  dueCardCount: number;
}

export interface AnalyticsInput {
  progress: UserProgress[];
  sessions: StudySession[];
  blueprint: Blueprint;
  now?: Date;
}

function sessionScore(session: StudySession): { attempted: number; correct: number } {
  if (session.kind === 'mock') {
    const ids = Array.isArray(session.meta?.questionIds) ? session.meta.questionIds.length : session.itemsAttempted;
    return { attempted: ids, correct: Math.min(session.itemsCorrect, ids) };
  }
  return { attempted: session.itemsAttempted, correct: Math.min(session.itemsCorrect, session.itemsAttempted) };
}

/** Dates (local YYYY-MM-DD) with at least one recorded study action. */
export function activityDateSet(progress: UserProgress[], sessions: StudySession[]): Set<string> {
  const set = new Set<string>();
  for (const s of sessions) set.add(localDateKey(new Date(s.startedAt)));
  for (const p of progress) if (p.lastSeenAt) set.add(localDateKey(new Date(p.lastSeenAt)));
  return set;
}

/** Current streak: today plus earlier days in a row. If today has no activity, count from yesterday. */
export function computeStreak(dates: Set<string>, now: Date = new Date()): number {
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!dates.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (dates.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function trendDayKeys(now: Date, days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  }
  return keys;
}

/** Accuracy per local day from saved sessions (practice, mock, subnetting). Oldest day first. */
export function buildAccuracyTrend(sessions: StudySession[], days: number, now: Date = new Date()): DailyActivity[] {
  const keys = trendDayKeys(now, days);
  const buckets = new Map(keys.map((k) => [k, { attempted: 0, correct: 0 }]));
  for (const session of sessions) {
    const score = sessionScore(session);
    if (score.attempted <= 0) continue;
    const key = localDateKey(new Date(session.startedAt));
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.attempted += score.attempted;
    bucket.correct += score.correct;
  }
  return keys.map((date) => {
    const b = buckets.get(date)!;
    return {
      date,
      attempted: b.attempted,
      correct: b.correct,
      accuracy: b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : null,
    };
  });
}

export function buildDashboard(input: AnalyticsInput): DashboardStats {
  const now = input.now ?? new Date();
  const bp = input.blueprint;
  const questionRows = input.progress.filter((p) => p.kind === 'question');
  const cardRows = input.progress.filter((p) => p.kind === 'flashcard');

  // Readiness estimate: practice accuracy per domain, weighted by exam weights.
  const domains: DomainStat[] = bp.domains.map((domain) => {
    const prefix = domain.id.split('.')[0];
    const rows = questionRows.filter((r) => topTopicId(r.topicId, bp).split('.')[0] === prefix);
    const attempts = rows.reduce((sum, r) => sum + r.attempts, 0);
    const correct = rows.reduce((sum, r) => sum + r.correct, 0);
    const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : null;
    return {
      domainId: prefix,
      name: domain.name,
      weight: domain.weight,
      attempts,
      correct,
      accuracy,
      weightedPoints: accuracy === null ? null : (accuracy * domain.weight) / 100,
    };
  });
  const covered = domains.filter((d) => d.accuracy !== null);
  const coveredWeight = covered.reduce((sum, d) => sum + d.weight, 0);
  const readiness =
    coveredWeight > 0
      ? Math.round(covered.reduce((sum, d) => sum + (d.accuracy ?? 0) * d.weight, 0) / coveredWeight)
      : null;

  const shares = new Map(topicWeightShares(bp).map(({ topic, weight }) => [topic.id, weight]));
  const topics: TopicStat[] = bp.topics.map((topic) => {
    const rows = questionRows.filter((r) => topTopicId(r.topicId, bp) === topic.id);
    const attempts = rows.reduce((sum, r) => sum + r.attempts, 0);
    const correct = rows.reduce((sum, r) => sum + r.correct, 0);
    const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : null;
    let lastSeenAt: string | null = null;
    for (const row of rows) {
      if (row.lastSeenAt && (!lastSeenAt || row.lastSeenAt > lastSeenAt)) lastSeenAt = row.lastSeenAt;
    }
    const domainId = topic.id.split('.')[0];
    const domain = bp.domains.find((d) => d.id.split('.')[0] === domainId);
    return {
      topicId: topic.id,
      title: topic.title,
      domainId,
      domainWeight: domain?.weight ?? 0,
      weightShare: shares.get(topic.id) ?? 0,
      attempts,
      correct,
      accuracy,
      level: heatLevel(accuracy),
      lastSeenAt,
    };
  });

  const dates = activityDateSet(input.progress, input.sessions);
  const totalAttempts = questionRows.reduce((sum, r) => sum + r.attempts, 0);
  const totalCorrect = questionRows.reduce((sum, r) => sum + r.correct, 0);
  const answeredRows = questionRows.filter((r) => r.attempts > 0);

  const reviewedCards = cardRows.filter((r) => r.attempts > 0);
  const cardReviews = reviewedCards.reduce((sum, r) => sum + r.attempts, 0);
  const cardCorrect = reviewedCards.reduce((sum, r) => sum + r.correct, 0);

  const mocks = input.sessions
    .filter((s) => s.kind === 'mock')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  let latestMock: LatestMock | null = null;
  if (mocks[0]) {
    const score = sessionScore(mocks[0]);
    latestMock = {
      id: mocks[0].id,
      startedAt: mocks[0].startedAt,
      readiness: score.attempted > 0 ? Math.round((score.correct / score.attempted) * 100) : 0,
      total: score.attempted,
      correct: score.correct,
    };
  }

  return {
    readiness,
    domains,
    topics,
    streak: computeStreak(dates, now),
    timeStudiedMs: input.sessions.reduce((sum, s) => sum + (s.durationMs ?? 0), 0),
    questionsAnswered: totalAttempts,
    questionsTried: answeredRows.length,
    accuracy: totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null,
    latestMock,
    trend7: buildAccuracyTrend(input.sessions, 7, now),
    trend30: buildAccuracyTrend(input.sessions, 30, now),
    cardsReviewed: cardReviews,
    cardsStudied: reviewedCards.length,
    retentionRate: cardReviews > 0 ? Math.round((cardCorrect / cardReviews) * 100) : null,
    dueCardCount: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Weakness engine                                                     */
/* ------------------------------------------------------------------ */

export interface TopicWeakness {
  topicId: string;
  title: string;
  domainId: string;
  /** Effective topic weight: domain weight / topics in the domain. */
  weight: number;
  attempts: number;
  correct: number;
  accuracy: number;
  errorRate: number;
  lastMistakeAt: string | null;
  /** 1 for a mistake today, falls to about 0.5 after a week. No recent mistake gets 0.1. */
  recency: number;
  /** weight * errorRate * recency. */
  score: number;
}

/**
 * Ranks topics by weight x error rate x recency of mistakes.
 * Only topics with at least one practice answer are included.
 */
export function rankWeakTopics(input: { progress: UserProgress[]; blueprint: Blueprint; now?: Date }): TopicWeakness[] {
  const now = input.now ?? new Date();
  const bp = input.blueprint;
  const shares = new Map(topicWeightShares(bp).map(({ topic, weight }) => [topic.id, weight]));
  const grouped = new Map<string, { attempts: number; correct: number; lastMistakeAt: string | null }>();

  for (const row of input.progress) {
    if (row.kind !== 'question' || row.attempts <= 0) continue;
    const topicId = topTopicId(row.topicId, bp);
    if (!shares.has(topicId)) continue;
    const entry = grouped.get(topicId) ?? { attempts: 0, correct: 0, lastMistakeAt: null };
    entry.attempts += row.attempts;
    entry.correct += row.correct;
    if (row.lastCorrect === false && row.lastSeenAt) {
      if (!entry.lastMistakeAt || row.lastSeenAt > entry.lastMistakeAt) entry.lastMistakeAt = row.lastSeenAt;
    }
    grouped.set(topicId, entry);
  }

  const out: TopicWeakness[] = [];
  for (const [topicId, stats] of grouped) {
    const topic = bp.topics.find((t) => t.id === topicId);
    if (!topic) continue;
    const accuracy = stats.correct / stats.attempts;
    const errorRate = 1 - accuracy;
    const weight = shares.get(topicId) ?? 0;
    let recency = 0.1;
    if (stats.lastMistakeAt) {
      const days = Math.max(0, (now.getTime() - new Date(stats.lastMistakeAt).getTime()) / DAY_MS);
      recency = 1 / (1 + days / 7);
    }
    out.push({
      topicId,
      title: topic.title,
      domainId: topicId.split('.')[0],
      weight,
      attempts: stats.attempts,
      correct: stats.correct,
      accuracy: Math.round(accuracy * 100),
      errorRate,
      lastMistakeAt: stats.lastMistakeAt,
      recency,
      score: weight * errorRate * recency,
    });
  }

  return out.sort(
    (a, b) =>
      b.score - a.score ||
      b.errorRate - a.errorRate ||
      b.attempts - a.attempts ||
      a.topicId.localeCompare(b.topicId, undefined, { numeric: true }),
  );
}

export interface RecommendedAction {
  id: string;
  title: string;
  detail: string;
  to: string;
}

export interface RecommendInput {
  weakTopics: TopicWeakness[];
  questionCountByTopic: Record<string, number>;
  dueCards: number;
  mistakeCount: number;
  hasAnyAnswers: boolean;
  hasLatestMock: boolean;
  nextPlanTask?: { label: string; to?: string; date: string } | null;
}

/** Up to 3 next actions, strongest first. */
export function recommendActions(input: RecommendInput): RecommendedAction[] {
  const actions: RecommendedAction[] = [];
  const add = (action: RecommendedAction) => {
    if (actions.length >= 3 || actions.some((a) => a.id === action.id)) return;
    actions.push(action);
  };

  for (const weak of input.weakTopics) {
    if (actions.length >= 2) break;
    const available = input.questionCountByTopic[weak.topicId] ?? 0;
    const label = `${weak.topicId} ${weak.title}`;
    if (available > 0) {
      const size = Math.min(TOPIC_DRILL_SIZE, available);
      add({
        id: `drill-${weak.topicId}`,
        title: `Do the ${size}-question drill on ${label}`,
        detail: `Weak spot: ${weak.accuracy}% accuracy over ${weak.attempts} answers.`,
        to: `/practice/session?mode=topic&topic=${encodeURIComponent(weak.topicId)}`,
      });
    } else {
      const hasLesson = lessonForTopic(weak.topicId) !== undefined;
      add({
        id: `review-${weak.topicId}`,
        title: `Review the ${hasLesson ? 'lesson' : 'study material'} for ${label}`,
        detail: `Weak spot: ${weak.accuracy}% accuracy over ${weak.attempts} answers.`,
        to: hasLesson ? `/learn/lesson/${encodeURIComponent(weak.topicId)}` : '/ai',
      });
    }
  }

  if (input.dueCards > 0) {
    add({
      id: 'due-cards',
      title: `Review ${input.dueCards} due card${input.dueCards === 1 ? '' : 's'}`,
      detail: 'Due today in your flashcard queue.',
      to: '/flashcards/review',
    });
  } else if (input.mistakeCount > 0) {
    add({
      id: 'mistakes',
      title: `Review ${input.mistakeCount} mistake${input.mistakeCount === 1 ? '' : 's'}`,
      detail: 'Questions you got wrong on your latest try.',
      to: '/practice/session?mode=mistakes',
    });
  } else if (!input.hasAnyAnswers) {
    add({
      id: 'quick5',
      title: 'Start Quick 5',
      detail: 'Five mixed questions give you your first data points.',
      to: '/practice/session?mode=quick5',
    });
  }

  if (input.nextPlanTask) {
    add({
      id: 'plan-next',
      title: `Plan for ${input.nextPlanTask.date}: ${input.nextPlanTask.label}`,
      detail: 'Your next task in the study planner.',
      to: input.nextPlanTask.to ?? '/progress',
    });
  } else {
    add({
      id: 'no-plan',
      title: 'Set your exam date and weekly hours',
      detail: 'Get a day-by-day study plan up to exam day.',
      to: '/progress',
    });
  }

  if (input.hasAnyAnswers && !input.hasLatestMock) {
    add({
      id: 'first-mock',
      title: 'Take your first mock exam',
      detail: 'A timed run shows your readiness estimate under exam conditions.',
      to: '/exam',
    });
  }

  return actions.slice(0, 3);
}

/* ------------------------------------------------------------------ */
/* Error analysis                                                      */
/* ------------------------------------------------------------------ */

export interface WhyCount {
  why: WhyMissed;
  count: number;
}

/** Counts latest "why missed" tags on cards and questions. */
export function whyMissedBreakdown(progress: UserProgress[]): WhyCount[] {
  const counts: Record<WhyMissed, number> = { misread: 0, 'knowledge-gap': 0, confusion: 0 };
  for (const row of progress) {
    if (row.whyMissed) counts[row.whyMissed] += 1;
  }
  return WHY_MISSED_ORDER.map((why) => ({ why, count: counts[why] }));
}

export interface ConfusedPair {
  label: string;
  count: number;
}

/** Most common "confused with" notes, grouped without case or extra spaces. */
export function confusedPairs(progress: UserProgress[], limit = 5): ConfusedPair[] {
  const map = new Map<string, { label: string; count: number }>();
  for (const row of progress) {
    if (row.whyMissed !== 'confusion') continue;
    const note = (row.whyMissedNote ?? '').replace(/\s+/g, ' ').trim();
    if (!note) continue;
    const key = note.toLowerCase();
    const current = map.get(key);
    if (current) current.count += 1;
    else map.set(key, { label: note, count: 1 });
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}
