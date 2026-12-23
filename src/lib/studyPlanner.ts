import { getBlueprint } from './blueprints';
import { isDateOnOrAfter, needsV11Warning, V2_0_FIRST_EXAM_DATE } from './examRules';
import { lessonForTopic } from './lessons';
import { localDateKey } from './practiceEngine';
import type { Blueprint, BlueprintVersion, Topic } from './schemas';

/** Sunday is a rest day when it is not a mock day or the final day. */
export const REST_WEEKDAY = 0;

/** Remaining days before the exam that get a mock exam: one per week in the last 4 weeks. */
export const MOCK_REMAINING_DAYS = [25, 18, 11, 4];

/** Plans longer than this are cut off to keep the page fast. */
export const PLANNER_MAX_DAYS = 400;

export const LIGHT_FINAL_MINUTES = 20;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type PlanDayKind = 'study' | 'review' | 'mock' | 'light' | 'rest';
export type PlanItemKind = 'topic' | 'review' | 'mock' | 'light';

export interface PlanItem {
  kind: PlanItemKind;
  label: string;
  topicId?: string;
  to?: string;
}

export interface PlanDay {
  date: string;
  weekday: string;
  kind: PlanDayKind;
  title: string;
  minutes: number;
  items: PlanItem[];
}

export interface PlanWeek {
  index: number;
  label: string;
  start: string;
  end: string;
  minutes: number;
  days: PlanDay[];
}

export interface StudyPlan {
  blueprintVersion: BlueprintVersion;
  warnV11: boolean;
  startDate: string;
  examDate: string;
  weeklyHours: number;
  daysUntilExam: number;
  totalMinutes: number;
  studyDays: number;
  reviewDays: number;
  mockDays: number;
  topicCount: number;
  behind: boolean;
  missedDays: string[];
  weeks: PlanWeek[];
  days: PlanDay[];
}

export interface PlannerInput {
  examDate: string | null;
  weeklyHours: number;
  selectedBlueprint: BlueprintVersion;
  today?: Date;
  plannerStartDate?: string | null;
  activityDates?: Iterable<string>;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function dateKey(date: Date): string {
  return localDateKey(date);
}

export function addDays(key: string, days: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** Whole days from key `a` to key `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  const da = parseDateKey(a);
  const db = parseDateKey(b);
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

export function weekdayLabel(key: string): string {
  return WEEKDAYS[parseDateKey(key).getDay()];
}

/** For example "Mon 4 Jan". */
export function formatDayLabel(key: string): string {
  return parseDateKey(key).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Exam dates on or after 3 Feb 2027 always use v2.0. Warn when v1.1 is still selected. */
export function planBlueprintVersion(
  selected: BlueprintVersion,
  examDate: string | null,
): { version: BlueprintVersion; warnV11: boolean } {
  const version: BlueprintVersion =
    examDate && isDateOnOrAfter(examDate, V2_0_FIRST_EXAM_DATE) ? 'v2.0' : selected;
  return { version, warnV11: needsV11Warning(selected, examDate) };
}

export function clampWeeklyHours(value: number): number {
  if (!Number.isFinite(value)) return 7;
  return Math.max(1, Math.min(80, Math.round(value * 2) / 2));
}

function shortTitle(title: string, max = 60): string {
  return title.length <= max ? title : `${title.slice(0, max - 1).trimEnd()}…`;
}

/** Topics ordered by domain weight first (highest first), then blueprint order inside each domain. */
export function orderedTopics(bp: Blueprint): Topic[] {
  const domains = [...bp.domains].sort(
    (a, b) => b.weight - a.weight || a.id.localeCompare(b.id, undefined, { numeric: true }),
  );
  const out: Topic[] = [];
  for (const domain of domains) {
    const prefix = domain.id.split('.')[0];
    for (const topic of bp.topics) {
      if (topic.id.split('.')[0] === prefix) out.push(topic);
    }
  }
  return out;
}

function topicItem(topic: Topic): PlanItem {
  const domainId = topic.id.split('.')[0];
  return {
    kind: 'topic',
    topicId: topic.id,
    label: `Study ${topic.id} ${topic.title}`,
    to: lessonForTopic(topic.id) ? `/learn/lesson/${topic.id}` : `/learn/domain/${domainId}`,
  };
}

/**
 * Builds a day-by-day plan from today to exam day.
 * - High-weight domains come first.
 * - Every 7th day and the day before the exam are review days.
 * - The last 4 weeks have one mock exam day each week.
 * - Exam day is a light final day. Sundays are rest days.
 * - If the user missed planned days, the plan starts again from today (behind = true).
 */
export function buildStudyPlan(input: PlannerInput): StudyPlan | null {
  const today = input.today ?? new Date();
  const todayKey = dateKey(today);
  if (!input.examDate || input.examDate < todayKey) return null;

  const weeklyHours = clampWeeklyHours(input.weeklyHours);
  const { version, warnV11 } = planBlueprintVersion(input.selectedBlueprint, input.examDate);
  const bp = getBlueprint(version);
  const totalDays = Math.min(daysBetween(todayKey, input.examDate) + 1, PLANNER_MAX_DAYS);
  const dailyMinutes = Math.round((weeklyHours * 60) / 6 / 5) * 5;
  const topics = orderedTopics(bp);

  // Classify each day first, then fill study days with topics.
  interface Draft {
    date: string;
    remaining: number;
    kind: PlanDayKind;
    minutes: number;
  }
  const drafts: Draft[] = [];
  for (let i = 0; i < totalDays; i++) {
    const date = addDays(todayKey, i);
    const remaining = daysBetween(date, input.examDate);
    const weekday = parseDateKey(date).getDay();
    let kind: PlanDayKind;
    let minutes = dailyMinutes;
    if (remaining === 0) {
      kind = 'light';
      minutes = Math.min(LIGHT_FINAL_MINUTES, dailyMinutes);
    } else if (MOCK_REMAINING_DAYS.includes(remaining)) {
      kind = 'mock';
    } else if (weekday === REST_WEEKDAY) {
      kind = 'rest';
      minutes = 0;
    } else if (remaining === 1 || i % 7 === 6) {
      kind = 'review';
    } else {
      kind = 'study';
    }
    drafts.push({ date, remaining, kind, minutes });
  }

  const studyDayCount = drafts.filter((d) => d.kind === 'study').length;
  const perDay = Math.max(1, Math.ceil(topics.length / Math.max(1, studyDayCount)));
  let topicCursor = 0;
  const days: PlanDay[] = [];

  for (const draft of drafts) {
    const weekday = weekdayLabel(draft.date);
    if (draft.kind === 'light') {
      days.push({
        date: draft.date,
        weekday,
        kind: 'light',
        title: 'Light final review',
        minutes: draft.minutes,
        items: [
          {
            kind: 'light',
            label: 'Skim your weak-topic notes and flashcards for 20 minutes. Stop early and rest.',
            to: '/flashcards/review',
          },
        ],
      });
      continue;
    }
    if (draft.kind === 'mock') {
      days.push({
        date: draft.date,
        weekday,
        kind: 'mock',
        title: 'Mock exam day',
        minutes: draft.minutes,
        items: [
          { kind: 'mock', label: 'Mock exam: Half or Sprint length, timed, no notes', to: '/exam' },
          { kind: 'review', label: 'Review every missed question and note why you missed it', to: '/exam' },
        ],
      });
      continue;
    }
    if (draft.kind === 'rest') {
      days.push({
        date: draft.date,
        weekday,
        kind: 'rest',
        title: 'Rest day',
        minutes: 0,
        items: [],
      });
      continue;
    }
    if (draft.kind === 'review') {
      days.push({
        date: draft.date,
        weekday,
        kind: 'review',
        title: draft.remaining === 1 ? 'Review day (day before the exam)' : 'Review day',
        minutes: draft.minutes,
        items: [
          { kind: 'review', label: 'Clear due flashcards', to: '/flashcards/review' },
          { kind: 'review', label: 'Redo drills on your weakest topics', to: '/practice' },
          { kind: 'review', label: 'Skim the "Remember" lines in lessons you finished', to: '/learn' },
        ],
      });
      continue;
    }

    // Study day: take the next topics (front-loaded order).
    const slice = topics.slice(topicCursor, topicCursor + perDay);
    topicCursor += slice.length;
    if (slice.length === 0) {
      // All topics are scheduled. Extra study days become review days.
      days.push({
        date: draft.date,
        weekday,
        kind: 'review',
        title: 'Review day',
        minutes: draft.minutes,
        items: [
          { kind: 'review', label: 'Clear due flashcards', to: '/flashcards/review' },
          { kind: 'review', label: 'Redo drills on your weakest topics', to: '/practice' },
        ],
      });
      continue;
    }
    days.push({
      date: draft.date,
      weekday,
      kind: 'study',
      title: slice.map((t) => t.id).join(' + '),
      minutes: draft.minutes,
      items: [
        ...slice.map(topicItem),
        { kind: 'review', label: 'Clear due flashcards', to: '/flashcards/review' },
      ],
    });
  }

  // Behind check: planned non-Sunday days from plannerStartDate to yesterday with no activity.
  const missedDays: string[] = [];
  if (input.plannerStartDate && input.plannerStartDate < todayKey) {
    const active = new Set(input.activityDates ?? []);
    let cursor = input.plannerStartDate;
    let guard = 0;
    while (cursor < todayKey && guard < PLANNER_MAX_DAYS) {
      guard += 1;
      if (parseDateKey(cursor).getDay() !== REST_WEEKDAY && !active.has(cursor)) missedDays.push(cursor);
      cursor = addDays(cursor, 1);
    }
  }

  // Group into weeks that start on Monday.
  const weeks: PlanWeek[] = [];
  for (const day of days) {
    const weekdayIndex = (parseDateKey(day.date).getDay() + 6) % 7; // Monday = 0
    const weekStart = addDays(day.date, -weekdayIndex);
    let week = weeks[weeks.length - 1];
    if (!week || week.start !== weekStart) {
      week = {
        index: weeks.length + 1,
        label: '',
        start: weekStart,
        end: addDays(weekStart, 6),
        minutes: 0,
        days: [],
      };
      weeks.push(week);
    }
    week.days.push(day);
    week.minutes += day.minutes;
  }
  for (const week of weeks) {
    const first = week.days[0].date;
    const last = week.days[week.days.length - 1].date;
    week.label = `Week ${week.index} · ${formatRange(first, last)}`;
  }

  return {
    blueprintVersion: version,
    warnV11,
    startDate: todayKey,
    examDate: input.examDate,
    weeklyHours,
    daysUntilExam: daysBetween(todayKey, input.examDate),
    totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0),
    studyDays: days.filter((d) => d.kind === 'study').length,
    reviewDays: days.filter((d) => d.kind === 'review').length,
    mockDays: days.filter((d) => d.kind === 'mock').length,
    topicCount: Math.min(topics.length, topicCursor),
    behind: missedDays.length > 0,
    missedDays,
    weeks,
    days,
  };
}

function formatRange(first: string, last: string): string {
  const a = parseDateKey(first);
  const b = parseDateKey(last);
  const month = (d: Date) => d.toLocaleString('en', { month: 'short' });
  if (first === last) return `${month(a)} ${a.getDate()}`;
  if (a.getMonth() === b.getMonth()) return `${month(a)} ${a.getDate()}–${b.getDate()}`;
  return `${month(a)} ${a.getDate()} – ${month(b)} ${b.getDate()}`;
}

/** Days of the plan from `fromDate` for `count` days (used by the weekly report). */
export function planDaysFrom(plan: StudyPlan, fromDate: string, count: number): PlanDay[] {
  const out: PlanDay[] = [];
  for (let i = 0; i < count; i++) {
    const key = addDays(fromDate, i);
    const day = plan.days.find((d) => d.date === key);
    if (day) out.push(day);
  }
  return out;
}

/** First day with a task at or after today (for the "next action" list). */
export function nextPlanTask(plan: StudyPlan): { label: string; to?: string; date: string } | null {
  for (const day of plan.days) {
    if (day.kind === 'rest' || day.items.length === 0) continue;
    const first = day.items[0];
    return { label: `${shortTitle(day.title, 48)}`, to: first.to, date: day.date };
  }
  return null;
}
