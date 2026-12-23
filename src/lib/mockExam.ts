import type { Blueprint, Question } from './schemas';
import { isCorrectResponse, shuffled, type QuestionResponse } from './practiceGrading';
import { questionTopicTitle } from './questions';

export type ExamLength = 'full' | 'half' | 'sprint';

export const EXAM_LENGTH_OPTIONS: { value: ExamLength; label: string; description: string }[] = [
  { value: 'full', label: 'Full', description: 'Default 100 questions. Change the count in Settings.' },
  { value: 'half', label: 'Half', description: '50 questions.' },
  { value: 'sprint', label: 'Sprint', description: '25 questions.' },
];

export const HALF_EXAM_QUESTIONS = 50;
export const SPRINT_EXAM_QUESTIONS = 25;
export const DEFAULT_FULL_EXAM_QUESTIONS = 100;
export const MIN_FULL_EXAM_QUESTIONS = 25;
export const MAX_FULL_EXAM_QUESTIONS = 300;
export const EXAM_DURATION_MINUTES = 120;
export const HALF_EXAM_DURATION_MINUTES = 60;
export const SPRINT_EXAM_DURATION_MINUTES = 30;
export const DEFAULT_TARGET_SCORE = 80;

export function clampFullLength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FULL_EXAM_QUESTIONS;
  return Math.max(MIN_FULL_EXAM_QUESTIONS, Math.min(MAX_FULL_EXAM_QUESTIONS, Math.round(value)));
}

export function clampTargetScore(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TARGET_SCORE;
  return Math.max(1, Math.min(100, Math.round(value)));
}

export function examQuestionCount(length: ExamLength, fullLength: number): number {
  if (length === 'half') return HALF_EXAM_QUESTIONS;
  if (length === 'sprint') return SPRINT_EXAM_QUESTIONS;
  return clampFullLength(fullLength);
}

export function examDurationMinutes(length: ExamLength): number {
  if (length === 'half') return HALF_EXAM_DURATION_MINUTES;
  if (length === 'sprint') return SPRINT_EXAM_DURATION_MINUTES;
  return EXAM_DURATION_MINUTES;
}

export function examLengthLabel(length: ExamLength): string {
  return EXAM_LENGTH_OPTIONS.find((l) => l.value === length)?.label ?? length;
}

/** Performance-based tasks are placeholders until the CLI simulator arrives (Prompt 7). */
export interface PerformanceTaskStub {
  id: string;
  kind: 'cli' | 'exhibit';
  topicId: string;
  title: string;
  prompt: string;
  note: string;
}

const STUB_NOTE =
  'Simulator task placeholder. The CLI and exhibit simulator arrives in a later build step. This task is not graded in this build.';

export const PERFORMANCE_TASKS: PerformanceTaskStub[] = [
  {
    id: 'perf-1',
    kind: 'cli',
    topicId: '2.1',
    title: 'Configure an 802.1Q trunk',
    prompt:
      'On Switch1, configure interface GigabitEthernet0/1 as an 802.1Q trunk with native VLAN 99. Then verify the trunk state with a show command.',
    note: STUB_NOTE,
  },
  {
    id: 'perf-2',
    kind: 'exhibit',
    topicId: '1.1',
    title: 'Diagnose a duplex mismatch',
    prompt:
      'Open the show interfaces output for GigabitEthernet0/1. Find the cause of the late collisions and CRC errors, then state the fix.',
    note: STUB_NOTE,
  },
  {
    id: 'perf-3',
    kind: 'cli',
    topicId: '4.6',
    title: 'Apply an extended ACL',
    prompt:
      'On R1, create and apply an extended ACL that permits HTTP from 10.0.0.0/24 to 192.168.10.10 and blocks other traffic from 10.0.0.0/24 inbound on GigabitEthernet0/0.',
    note: STUB_NOTE,
  },
];

/** At least 2 performance-based tasks per full exam. */
export function performanceTaskCount(length: ExamLength): number {
  return length === 'full' ? 2 : 1;
}

export function performanceTasksFor(length: ExamLength): PerformanceTaskStub[] {
  return PERFORMANCE_TASKS.slice(0, performanceTaskCount(length));
}

/** Splits `total` questions across the blueprint domains by weight (largest remainder method). */
export function domainTargetCounts(bp: Blueprint, total: number): { domainId: string; target: number }[] {
  const quotas = bp.domains.map((d, index) => {
    const exact = (d.weight / 100) * total;
    const floor = Math.floor(exact);
    return { domainId: d.id.split('.')[0], index, floor, remainder: exact - floor };
  });
  let remaining = total - quotas.reduce((sum, q) => sum + q.floor, 0);
  const order = [...quotas].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const q of order) {
    if (remaining <= 0) break;
    q.floor += 1;
    remaining -= 1;
  }
  return quotas.map((q) => ({ domainId: q.domainId, target: q.floor }));
}

export interface AttemptLike {
  startedAt: string;
  questionIds: string[];
}

/** Question IDs seen in the last `count` mock attempts (newest first). */
export function recentQuestionIds(attempts: AttemptLike[], count = 2): Set<string> {
  const sorted = [...attempts].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, count);
  const ids = new Set<string>();
  for (const attempt of sorted) for (const id of attempt.questionIds) ids.add(id);
  return ids;
}

export interface BuildExamInput {
  blueprint: Blueprint;
  total: number;
  pool: Question[];
  rng?: () => number;
  /** Questions from the last 2 attempts; used only when the fresh pool is exhausted. */
  recentIds?: Set<string>;
}

/**
 * Picks the exam questions: per-domain target counts by blueprint weight.
 * Questions from the last 2 attempts are avoided until the fresh pool runs out.
 * When a domain has no questions (for example Domains 3-5 in the current bank),
 * its slots are filled from the other available questions.
 */
export function buildExamQuestions(input: BuildExamInput): Question[] {
  const rng = input.rng ?? Math.random;
  const recent = input.recentIds ?? new Set<string>();
  const domainPrefixes = new Set(input.blueprint.domains.map((d) => d.id.split('.')[0]));
  const eligible = shuffled(
    input.pool.filter((q) => domainPrefixes.has(q.topicId.split('.')[0])),
    rng,
  );
  const fresh = eligible.filter((q) => !recent.has(q.id));
  const seen = eligible.filter((q) => recent.has(q.id));

  const picked: Question[] = [];
  const pickedIds = new Set<string>();

  // Pass 1: each domain gets its weighted target from fresh questions when possible.
  for (const { domainId, target } of domainTargetCounts(input.blueprint, input.total)) {
    let taken = 0;
    for (const q of fresh) {
      if (taken >= target || picked.length >= input.total) break;
      if (q.topicId.split('.')[0] !== domainId || pickedIds.has(q.id)) continue;
      picked.push(q);
      pickedIds.add(q.id);
      taken += 1;
    }
  }

  // Pass 2: fill any gap from the rest of the fresh pool (covers missing domains).
  for (const source of [fresh, seen]) {
    if (picked.length >= input.total) break;
    for (const q of source) {
      if (picked.length >= input.total) break;
      if (pickedIds.has(q.id)) continue;
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  return shuffled(picked, rng).slice(0, input.total);
}

export interface MockAttemptMeta {
  length: ExamLength;
  targetScore: number;
  questionIds: string[];
  responses: Record<string, QuestionResponse | null>;
  flagged: string[];
  performanceTaskIds: string[];
  performanceDone: Record<string, boolean>;
  submittedByTimeout?: boolean;
}

export function isAnswered(response: QuestionResponse | null | undefined): boolean {
  if (response === null || response === undefined) return false;
  if (Array.isArray(response)) return response.length > 0;
  return response.trim() !== '';
}

export interface DomainBreakdownRow {
  domainId: string;
  name: string;
  weight: number;
  questions: number;
  correct: number;
  percent: number | null;
  diff: number | null;
}

export interface TopicRankRow {
  topicId: string;
  title: string;
  questions: number;
  correct: number;
  accuracy: number;
}

export interface ReviewItem {
  question: Question;
  response: QuestionResponse | null;
  answered: boolean;
  correct: boolean;
  flagged: boolean;
}

export interface MockExamResult {
  scoredTotal: number;
  answered: number;
  unanswered: number;
  correct: number;
  readiness: number;
  targetScore: number;
  meetsTarget: boolean;
  pointsVsTarget: number;
  domains: DomainBreakdownRow[];
  flaggedCount: number;
  flaggedCorrect: number;
  unflaggedAnswered: number;
  unflaggedCorrect: number;
  secondsPerQuestion: number | null;
  durationMs: number;
  performanceTotal: number;
  performanceDone: number;
  fixFirst: TopicRankRow[];
  review: ReviewItem[];
}

/** Grades a submitted attempt. Unanswered questions count as incorrect in the estimate. */
export function gradeMockAttempt(
  meta: MockAttemptMeta,
  durationMs: number,
  pool: Question[],
  bp: Blueprint,
): MockExamResult {
  const byId = new Map(pool.map((q) => [q.id, q]));
  const flagged = new Set(meta.flagged);
  const review: ReviewItem[] = [];
  for (const id of meta.questionIds) {
    const question = byId.get(id);
    if (!question) continue;
    const response = meta.responses[id] ?? null;
    const answered = isAnswered(response);
    const correct = answered && response !== null && isCorrectResponse(question, response);
    review.push({ question, response, answered, correct, flagged: flagged.has(id) });
  }

  const scoredTotal = review.length;
  const answered = review.filter((r) => r.answered).length;
  const correct = review.filter((r) => r.correct).length;
  const readiness = scoredTotal > 0 ? Math.round((correct / scoredTotal) * 100) : 0;
  const targetScore = meta.targetScore;

  const domains: DomainBreakdownRow[] = bp.domains.map((domain) => {
    const prefix = domain.id.split('.')[0];
    const rows = review.filter((r) => r.question.topicId.split('.')[0] === prefix);
    const domainCorrect = rows.filter((r) => r.correct).length;
    const percent = rows.length > 0 ? Math.round((domainCorrect / rows.length) * 100) : null;
    return {
      domainId: prefix,
      name: domain.name,
      weight: domain.weight,
      questions: rows.length,
      correct: domainCorrect,
      percent,
      diff: percent === null ? null : percent - domain.weight,
    };
  });

  const flaggedRows = review.filter((r) => r.flagged);
  const unflaggedAnsweredRows = review.filter((r) => !r.flagged && r.answered);
  const flaggedCount = flaggedRows.length;
  const flaggedCorrect = flaggedRows.filter((r) => r.correct).length;
  const unflaggedAnswered = unflaggedAnsweredRows.length;
  const unflaggedCorrect = unflaggedAnsweredRows.filter((r) => r.correct).length;

  const secondsPerQuestion = answered > 0 ? Math.round(durationMs / answered / 100) / 10 : null;

  // Rank topics by exam accuracy (lowest first), then by domain weight.
  const topicMap = new Map<string, { questions: number; correct: number }>();
  for (const row of review) {
    const current = topicMap.get(row.question.topicId) ?? { questions: 0, correct: 0 };
    current.questions += 1;
    if (row.correct) current.correct += 1;
    topicMap.set(row.question.topicId, current);
  }
  const domainWeight = new Map(bp.domains.map((d) => [d.id.split('.')[0], d.weight]));
  const fixFirst: TopicRankRow[] = [...topicMap.entries()]
    .map(([topicId, stats]) => ({
      topicId,
      title: questionTopicTitle(bp, topicId),
      questions: stats.questions,
      correct: stats.correct,
      accuracy: stats.correct / stats.questions,
    }))
    .sort(
      (a, b) =>
        a.accuracy - b.accuracy ||
        (domainWeight.get(b.topicId.split('.')[0]) ?? 0) - (domainWeight.get(a.topicId.split('.')[0]) ?? 0) ||
        b.questions - a.questions ||
        a.topicId.localeCompare(b.topicId),
    );

  const performanceDone = meta.performanceTaskIds.filter((id) => meta.performanceDone[id]).length;

  return {
    scoredTotal,
    answered,
    unanswered: scoredTotal - answered,
    correct,
    readiness,
    targetScore,
    meetsTarget: readiness >= targetScore,
    pointsVsTarget: readiness - targetScore,
    domains,
    flaggedCount,
    flaggedCorrect,
    unflaggedAnswered,
    unflaggedCorrect,
    secondsPerQuestion,
    durationMs,
    performanceTotal: meta.performanceTaskIds.length,
    performanceDone,
    fixFirst,
    review,
  };
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
