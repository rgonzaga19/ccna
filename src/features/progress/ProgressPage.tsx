import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { builtinQuestions } from '../../lib/questions';
import { builtinFlashcards } from '../../lib/flashcards';
import { useFlashcardProgress } from '../../lib/flashcardProgress';
import { useCustomCards } from '../../lib/customCards';
import { buildQueue, countIntroducedToday } from '../../lib/flashcardQueue';
import { loadProgressData } from '../../lib/progressData';
import { createBackup, downloadBackup, restoreBackup } from '../../lib/backup';
import {
  backupFileName,
  parseBackup,
  summarizeBackup,
  type BackupFile,
} from '../../lib/backupFormat';
import {
  activityDateSet,
  buildDashboard,
  confusedPairs,
  formatDuration,
  rankWeakTopics,
  recommendActions,
  whyMissedBreakdown,
  WHY_MISSED_LABELS,
  type DailyActivity,
  type HeatLevel,
  type WhyCount,
} from '../../lib/analytics';
import {
  buildStudyPlan,
  dateKey,
  formatDayLabel,
  nextPlanTask,
  weekdayLabel,
  type PlanDayKind,
  type StudyPlan,
} from '../../lib/studyPlanner';
import type { StudySession, UserProgress } from '../../lib/schemas';

const HEAT_STYLES: Record<HeatLevel, string> = {
  none: 'border-slate-800 bg-slate-900 text-slate-500',
  weak: 'border-rose-500/50 bg-rose-500/15 text-rose-200',
  ok: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
  strong: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200',
};

const HEAT_LABELS: Record<HeatLevel, string> = {
  none: 'No answers yet',
  weak: 'Below 60%',
  ok: '60–79%',
  strong: '80% or more',
};

const PLAN_KIND_STYLES: Record<PlanDayKind, { label: string; cls: string }> = {
  study: { label: 'Study', cls: 'border-sky-500/50 bg-sky-500/10 text-sky-300' },
  review: { label: 'Review', cls: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300' },
  mock: { label: 'Mock', cls: 'border-amber-500/50 bg-amber-500/10 text-amber-300' },
  light: { label: 'Light', cls: 'border-violet-500/50 bg-violet-500/10 text-violet-300' },
  rest: { label: 'Rest', cls: 'border-slate-700 bg-slate-800/60 text-slate-400' },
};

const cardCls = 'rounded-2xl border border-slate-800 bg-slate-900 p-4';
const sectionTitleCls = 'text-sm font-semibold text-slate-100';
const primaryBtn =
  'rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-40';
const smallBtn =
  'rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const inputCls =
  'mt-2 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none';

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={cardCls}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-50">{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function TrendChart({ days, range }: { days: DailyActivity[]; range: 7 | 30 }) {
  const attempted = days.reduce((sum, d) => sum + d.attempted, 0);
  const correct = days.reduce((sum, d) => sum + d.correct, 0);
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : null;
  return (
    <div>
      <div
        className="flex h-24 items-end gap-1"
        role="img"
        aria-label={`Accuracy for the last ${range} days: ${
          accuracy === null ? 'no data yet' : `${accuracy}% over ${attempted} answers`
        }`}
      >
        {days.map((d) => (
          <div
            key={d.date}
            className="flex h-full flex-1 flex-col justify-end"
            title={`${d.date}: ${d.accuracy === null ? 'no answers' : `${d.accuracy}% (${d.correct}/${d.attempted})`}`}
          >
            <div
              className={`w-full rounded-t ${
                d.accuracy === null
                  ? 'bg-slate-800'
                  : d.accuracy >= 80
                    ? 'bg-emerald-500'
                    : d.accuracy >= 60
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
              }`}
              style={{ height: `${d.accuracy === null ? 4 : Math.max(8, d.accuracy)}%` }}
            />
          </div>
        ))}
      </div>
      {range === 7 && (
        <div className="mt-1 flex gap-1 text-center text-[10px] text-slate-500" aria-hidden="true">
          {days.map((d) => (
            <span key={d.date} className="flex-1">
              {weekdayLabel(d.date).slice(0, 1)}
            </span>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-400">
        {accuracy === null
          ? `No saved sessions in the last ${range} days. Practice, mock, and subnetting sessions appear here.`
          : `Last ${range} days: ${accuracy}% (${correct} of ${attempted} answers).`}
      </p>
    </div>
  );
}

function WhyBars({ counts }: { counts: WhyCount[] }) {
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  const barCls: Record<string, string> = {
    misread: 'bg-amber-400',
    'knowledge-gap': 'bg-rose-500',
    confusion: 'bg-violet-400',
  };
  return (
    <ul className="space-y-2">
      {counts.map((c) => {
        const pct = total > 0 ? Math.round((c.count / total) * 100) : 0;
        return (
          <li key={c.why}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
              <span>{WHY_MISSED_LABELS[c.why]}</span>
              <span className="text-slate-400">
                {c.count} {total > 0 ? `(${pct}%)` : ''}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
              <div className={`h-full rounded-full ${barCls[c.why]}`} style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PlanList({ plan, todayKey }: { plan: StudyPlan; todayKey: string }) {
  return (
    <div className="space-y-3">
      {plan.weeks.map((week, wi) => {
        const hasToday = week.days.some((d) => d.date === todayKey);
        return (
          <details
            key={week.start}
            open={wi === 0 || hasToday}
            className="rounded-xl border border-slate-800 bg-slate-950/40 p-3"
          >
            <summary className="cursor-pointer text-sm font-semibold text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400">
              {week.label} · {formatDuration(week.minutes * 60_000)}
            </summary>
            <ol className="mt-3 space-y-2">
              {week.days.map((day) => {
                const style = PLAN_KIND_STYLES[day.kind];
                const isToday = day.date === todayKey;
                return (
                  <li
                    key={day.date}
                    className={`rounded-lg border p-3 ${
                      isToday ? 'border-sky-500/60 bg-sky-500/5' : 'border-slate-800 bg-slate-900/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        {formatDayLabel(day.date)}
                        {isToday ? ' · Today' : ''}
                      </span>
                      <span className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style.cls}`}
                        >
                          {style.label}
                        </span>
                        {day.minutes > 0 && (
                          <span className="text-[11px] text-slate-500">{formatDuration(day.minutes * 60_000)}</span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-100">{day.title}</p>
                    {day.items.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs text-slate-400">
                        {day.items.map((item, i) => (
                          <li key={i}>
                            {item.to ? (
                              <Link to={item.to} className="text-sky-400 underline hover:text-sky-300">
                                {item.label}
                              </Link>
                            ) : (
                              item.label
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </details>
        );
      })}
    </div>
  );
}

export default function ProgressPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const examDate = useSettings((s) => s.examDate);
  const setExamDate = useSettings((s) => s.setExamDate);
  const weeklyHours = useSettings((s) => s.weeklyHours);
  const setWeeklyHours = useSettings((s) => s.setWeeklyHours);
  const plannerStartDate = useSettings((s) => s.plannerStartDate);
  const setPlannerStartDate = useSettings((s) => s.setPlannerStartDate);
  const targetScore = useSettings((s) => s.mockTargetScore);
  const newCardsPerDay = useSettings((s) => s.newCardsPerDay);
  const bp = getBlueprint(blueprintVersion);

  const [data, setData] = useState<{ progress: UserProgress[]; sessions: StudySession[] } | null>(null);
  const [trendRange, setTrendRange] = useState<7 | 30>(7);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{ backup: BackupFile; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const flashEntries = useFlashcardProgress((s) => s.entries);
  const flashLoaded = useFlashcardProgress((s) => s.loaded);
  const loadFlash = useFlashcardProgress((s) => s.load);
  const customCards = useCustomCards((s) => s.cards);
  const customLoaded = useCustomCards((s) => s.loaded);
  const loadCustom = useCustomCards((s) => s.load);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      loadProgressData()
        .then((d) => {
          if (!cancelled) setData(d);
        })
        .catch(() => {
          if (!cancelled) setData({ progress: [], sessions: [] });
        });
    };
    void loadFlash();
    void loadCustom();
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
    };
  }, [loadFlash, loadCustom]);

  const now = new Date();
  const todayKey = dateKey(now);

  // Start the planner clock the first time an exam date exists.
  useEffect(() => {
    if (examDate && !plannerStartDate) setPlannerStartDate(todayKey);
  }, [examDate, plannerStartDate, setPlannerStartDate, todayKey]);

  const dashboard = useMemo(() => {
    if (!data) return null;
    return buildDashboard({ progress: data.progress, sessions: data.sessions, blueprint: bp, now });
  }, [data, bp, now]);

  const dueCards = useMemo(() => {
    if (!flashLoaded || !customLoaded) return 0;
    const queue = buildQueue([...builtinFlashcards, ...customCards], flashEntries, {
      newPerDay: newCardsPerDay,
      introducedToday: countIntroducedToday(flashEntries, new Date()),
      now: new Date(),
    });
    return queue.dueCount + queue.newCount;
  }, [flashLoaded, customLoaded, customCards, flashEntries, newCardsPerDay]);

  const weakTopics = useMemo(
    () => (data ? rankWeakTopics({ progress: data.progress, blueprint: bp, now }) : []),
    [data, bp, now],
  );

  const questionCountByTopic = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of builtinQuestions) map[q.topicId] = (map[q.topicId] ?? 0) + 1;
    return map;
  }, []);

  const mistakeCount = useMemo(
    () =>
      data
        ? data.progress.filter((r) => r.kind === 'question' && r.lastCorrect === false).length
        : 0,
    [data],
  );

  const activityDates = useMemo(
    () => (data ? activityDateSet(data.progress, data.sessions) : new Set<string>()),
    [data],
  );

  const plan = useMemo(
    () =>
      buildStudyPlan({
        examDate,
        weeklyHours,
        selectedBlueprint: blueprintVersion,
        today: new Date(),
        plannerStartDate,
        activityDates,
      }),
    [examDate, weeklyHours, blueprintVersion, plannerStartDate, activityDates],
  );

  const actions = useMemo(() => {
    if (!data || !dashboard) return [];
    return recommendActions({
      weakTopics,
      questionCountByTopic,
      dueCards,
      mistakeCount,
      hasAnyAnswers: dashboard.questionsAnswered > 0,
      hasLatestMock: dashboard.latestMock !== null,
      nextPlanTask: plan ? nextPlanTask(plan) : null,
    });
  }, [data, dashboard, weakTopics, questionCountByTopic, dueCards, mistakeCount, plan]);

  const whyCounts = useMemo(() => (data ? whyMissedBreakdown(data.progress) : []), [data]);
  const confused = useMemo(() => (data ? confusedPairs(data.progress) : []), [data]);
  const whyTotal = whyCounts.reduce((sum, c) => sum + c.count, 0);

  const onExport = async () => {
    setImportError(null);
    try {
      const backup = await createBackup();
      downloadBackup(backup);
      setBackupMsg(
        `Backup downloaded: ${backupFileName()} (${backup.data.progress.length} progress rows, ${backup.data.sessions.length} sessions).`,
      );
    } catch {
      setBackupMsg(null);
      setImportError('Could not create the backup. Check that your browser allows downloads.');
    }
  };

  const onPickFile = async (file: File | null) => {
    setBackupMsg(null);
    setImportError(null);
    setPendingImport(null);
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseBackup(text);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      setPendingImport({ backup: result.backup, name: file.name });
    } catch {
      setImportError('Could not read the file.');
    }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    try {
      await restoreBackup(pendingImport.backup);
      window.location.reload();
    } catch {
      setImportError('Could not restore the backup. Your current data was not changed.');
      setPendingImport(null);
    }
  };

  const hasAnyData = data !== null && (data.progress.length > 0 || data.sessions.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-50">Progress</h2>
          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
            Blueprint {bp.version}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Your readiness estimate, topic heatmap, error analysis, and study plan. This is a study aid, not an official
          score. Cisco does not publish a passing score.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          All numbers come from data saved in this browser. Nothing leaves this device.
        </p>
        <Link to="/progress/report" className="mt-2 inline-block text-sm font-semibold text-sky-400 underline hover:text-sky-300">
          Open printable weekly report →
        </Link>
      </div>

      {blueprintVersion === 'v1.1' && (
        <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          Your blueprint is v1.1. Study content in this app uses v2.0 topic IDs, so some domains and topics may not map
          to your answers.
        </p>
      )}

      {/* Dashboard */}
      <section className="space-y-3" aria-labelledby="dashboard-heading">
        <h3 id="dashboard-heading" className={sectionTitleCls}>
          Dashboard
        </h3>
        {!data || !dashboard ? (
          <p className="text-sm text-slate-400">Loading your progress...</p>
        ) : (
          <>
            {!hasAnyData && (
              <p className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4 text-sm text-slate-400">
                No study data yet. Answer some questions, review cards, or run a practice session. Your dashboard fills
                in as you study.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatCard
                label="Readiness estimate"
                value={dashboard.readiness === null ? '—' : `${dashboard.readiness}%`}
                hint={
                  dashboard.readiness === null
                    ? 'Needs practice answers'
                    : `Weighted by exam weights · target ${targetScore}%`
                }
              />
              <StatCard
                label="Streak"
                value={`${dashboard.streak} ${dashboard.streak === 1 ? 'day' : 'days'}`}
                hint="Days in a row with study activity"
              />
              <StatCard
                label="Time studied"
                value={formatDuration(dashboard.timeStudiedMs)}
                hint="From saved practice, mock, and subnetting sessions"
              />
              <StatCard
                label="Questions answered"
                value={String(dashboard.questionsAnswered)}
                hint={
                  dashboard.accuracy === null
                    ? `${dashboard.questionsTried} questions tried`
                    : `${dashboard.accuracy}% correct · ${dashboard.questionsTried} questions tried`
                }
              />
              <StatCard
                label="Flashcard retention"
                value={dashboard.retentionRate === null ? '—' : `${dashboard.retentionRate}%`}
                hint={`${dashboard.cardsReviewed} reviews · ${dashboard.cardsStudied} cards studied`}
              />
              <StatCard
                label="Latest mock exam"
                value={dashboard.latestMock === null ? '—' : `${dashboard.latestMock.readiness}%`}
                hint={
                  dashboard.latestMock === null
                    ? 'No mock exam yet'
                    : `${dashboard.latestMock.correct} / ${dashboard.latestMock.total} · ${new Date(
                        dashboard.latestMock.startedAt,
                      ).toLocaleDateString()}`
                }
              />
            </div>
            {dashboard.latestMock && (
              <Link
                to={`/exam/results/${encodeURIComponent(dashboard.latestMock.id)}`}
                className="inline-block text-xs font-semibold text-sky-400 underline hover:text-sky-300"
              >
                View latest mock exam results →
              </Link>
            )}

            <div className={`${cardCls} space-y-2`}>
              <h4 className="text-sm font-semibold text-slate-100">Readiness by domain</h4>
              <p className="text-xs text-slate-500">
                Accuracy from practice answers, compared with each domain's exam weight. The overall estimate uses only
                domains with answers, scaled by weight.
              </p>
              <ul className="space-y-2">
                {dashboard.domains.map((d) => (
                  <li key={d.domainId} className="rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-slate-100">
                        <span className="mr-2 font-mono text-xs text-slate-500">{d.domainId}</span>
                        {d.name}
                      </span>
                      <span className="text-xs text-slate-400">
                        Weight {d.weight}% · {d.attempts} answer{d.attempts === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
                        <div
                          className={`h-full rounded-full ${
                            d.accuracy === null
                              ? 'bg-slate-800'
                              : d.accuracy >= 80
                                ? 'bg-emerald-500'
                                : d.accuracy >= 60
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                          }`}
                          style={{ width: `${d.accuracy ?? 0}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-xs font-semibold text-slate-200">
                        {d.accuracy === null ? 'No answers yet' : `${d.accuracy}% accuracy`}
                      </span>
                    </div>
                    {d.weightedPoints !== null && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Adds {d.weightedPoints.toFixed(1)} of {d.weight} possible points to the weighted estimate.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className={`${cardCls} space-y-3`}>
              <div>
                <h4 className="text-sm font-semibold text-slate-100">Topic heatmap</h4>
                <p className="text-xs text-slate-500">
                  Accuracy per topic from practice answers. Hover or focus a topic to see its title and score.
                </p>
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {dashboard.topics.map((t) => (
                  <span
                    key={t.topicId}
                    tabIndex={0}
                    title={`${t.topicId} ${t.title}: ${t.accuracy === null ? 'no answers yet' : `${t.accuracy}% over ${t.attempts} answers`}`}
                    className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 ${HEAT_STYLES[t.level]}`}
                  >
                    {t.topicId}
                    <span className="block text-[10px] font-normal opacity-80">
                      {t.accuracy === null ? '—' : `${t.accuracy}%`}
                    </span>
                    <span className="sr-only">
                      {' '}
                      {t.title}: {HEAT_LABELS[t.level]}
                    </span>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                {(['none', 'weak', 'ok', 'strong'] as HeatLevel[]).map((level) => (
                  <span key={level} className="flex items-center gap-1.5">
                    <span className={`inline-block h-3 w-3 rounded border ${HEAT_STYLES[level]}`} aria-hidden="true" />
                    {HEAT_LABELS[level]}
                  </span>
                ))}
              </div>
            </div>

            <div className={`${cardCls} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-100">Accuracy trend</h4>
                <div className="flex gap-1" role="group" aria-label="Trend range">
                  {([7, 30] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={trendRange === r}
                      onClick={() => setTrendRange(r)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        trendRange === r
                          ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                          : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-sky-500/60'
                      }`}
                    >
                      {r} days
                    </button>
                  ))}
                </div>
              </div>
              <TrendChart days={trendRange === 7 ? dashboard.trend7 : dashboard.trend30} range={trendRange} />
            </div>
          </>
        )}
      </section>

      {/* Weakness engine */}
      <section className="space-y-3" aria-labelledby="actions-heading">
        <h3 id="actions-heading" className={sectionTitleCls}>
          Your next 3 actions
        </h3>
        <p className="text-xs text-slate-500">
          Weak topics rank by topic weight × error rate × how recent the mistakes are.
        </p>
        {!data ? (
          <p className="text-sm text-slate-400">Loading...</p>
        ) : (
          <>
            <ol className="space-y-2">
              {actions.map((action, i) => (
                <li key={action.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-300">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-50">{action.title}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{action.detail}</p>
                      <Link
                        to={action.to}
                        className="mt-2 inline-block rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        Start
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {weakTopics.length > 0 && (
              <div className={`${cardCls} space-y-2`}>
                <h4 className="text-sm font-semibold text-slate-100">Weakest topics</h4>
                <ul className="space-y-1.5">
                  {weakTopics.slice(0, 5).map((w) => (
                    <li key={w.topicId} className="rounded-lg border border-slate-800 bg-slate-950/40 p-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-100">
                          <span className="mr-2 font-mono text-slate-500">{w.topicId}</span>
                          {w.title}
                        </span>
                        <span className="font-semibold text-amber-200">Score {w.score.toFixed(2)}</span>
                      </div>
                      <p className="mt-1 text-slate-400">
                        {w.accuracy}% accuracy · error rate {Math.round(w.errorRate * 100)}% · weight{' '}
                        {w.weight.toFixed(1)} ·{' '}
                        {w.lastMistakeAt
                          ? `last mistake ${new Date(w.lastMistakeAt).toLocaleDateString()}`
                          : 'no recent mistake'}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      {/* Error analysis */}
      <section className="space-y-3" aria-labelledby="errors-heading">
        <h3 id="errors-heading" className={sectionTitleCls}>
          Error analysis
        </h3>
        <div className={`${cardCls} space-y-2`}>
          <h4 className="text-sm font-semibold text-slate-100">Why I missed it</h4>
          <p className="text-xs text-slate-500">
            Latest tag on each card or question from flashcard review and wrong practice answers.
          </p>
          <WhyBars counts={whyCounts} />
          {whyTotal === 0 && (
            <p className="text-xs text-slate-400">
              No tags yet. Rate a flashcard "Again" or miss a practice question and pick a reason to start your error
              breakdown.
            </p>
          )}
        </div>
        <div className={`${cardCls} space-y-2`}>
          <h4 className="text-sm font-semibold text-slate-100">Most-confused pairs</h4>
          {confused.length === 0 ? (
            <p className="text-xs text-slate-400">
              No confusion notes yet. Choose "Confused with something" and name the other term. Example: RADIUS or
              TACACS+.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {confused.map((pair) => (
                <li
                  key={pair.label}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 break-words text-slate-200">{pair.label}</span>
                  <span className="shrink-0 text-xs font-semibold text-violet-300">
                    {pair.count} time{pair.count === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Study planner */}
      <section id="planner" className="space-y-3" aria-labelledby="planner-heading">
        <h3 id="planner-heading" className={sectionTitleCls}>
          Study planner
        </h3>
        <div className={`${cardCls} space-y-4`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="planner-exam-date" className="block text-xs font-semibold text-slate-300">
                Exam date
              </label>
              <input
                id="planner-exam-date"
                type="date"
                value={examDate ?? ''}
                onChange={(e) => {
                  const value = e.target.value || null;
                  setExamDate(value);
                  setPlannerStartDate(value ? dateKey(new Date()) : null);
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="planner-weekly-hours" className="block text-xs font-semibold text-slate-300">
                Study hours per week
              </label>
              <input
                id="planner-weekly-hours"
                type="number"
                min={1}
                max={80}
                step={0.5}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className={inputCls}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Hours are spread over 6 days. Sunday is a rest day. The last 4 weeks get one mock exam per week. The exam
            day is a light review day. If you miss days, the plan starts again from today.
          </p>
          {examDate && (
            <button
              type="button"
              onClick={() => setPlannerStartDate(todayKey)}
              className={smallBtn}
            >
              Restart plan from today
            </button>
          )}
        </div>

        {!plan ? (
          <p className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4 text-sm text-slate-400">
            {examDate
              ? 'Your exam date has passed. Set a new exam date to build a plan.'
              : 'Set your exam date and weekly hours to build a day-by-day study plan.'}
          </p>
        ) : (
          <>
            {plan.warnV11 && (
              <p role="alert" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-200">
                Your exam date is on or after 3 Feb 2027, so this plan uses blueprint v2.0. You still have v1.1
                selected in Settings. Switch to v2.0.
              </p>
            )}
            {plan.behind && (
              <p role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-200">
                You missed {plan.missedDays.length} planned study day{plan.missedDays.length === 1 ? '' : 's'} since
                you started ({plan.missedDays.slice(0, 5).join(', ')}
                {plan.missedDays.length > 5 ? ', ...' : ''}). The plan is recalculated from today.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                label="Days to exam"
                value={String(plan.daysUntilExam)}
                hint={`Plan uses blueprint ${plan.blueprintVersion}`}
              />
              <StatCard
                label="Total study time"
                value={formatDuration(plan.totalMinutes * 60_000)}
                hint={`${plan.weeklyHours} h per week`}
              />
              <StatCard
                label="Study days"
                value={String(plan.studyDays)}
                hint={`${plan.topicCount} topics scheduled`}
              />
              <StatCard
                label="Review and mock"
                value={`${plan.reviewDays} / ${plan.mockDays}`}
                hint="Review days / mock exam days"
              />
            </div>
            <PlanList plan={plan} todayKey={todayKey} />
          </>
        )}
      </section>

      {/* Backup and report */}
      <section className="space-y-3" aria-labelledby="backup-heading">
        <h3 id="backup-heading" className={sectionTitleCls}>
          Backup, restore, and report
        </h3>
        <div className={`${cardCls} space-y-3`}>
          <p className="text-xs text-slate-500">
            A backup file holds all progress, saved sessions, custom cards, error reports, and settings from this
            browser. Keep it private: it is not encrypted. Import replaces all current data on this device.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void onExport()} className={primaryBtn}>
              Export all progress (JSON)
            </button>
            <Link
              to="/progress/report"
              className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
            >
              Printable weekly report
            </Link>
          </div>
          <div>
            <label
              htmlFor="import-backup"
              className="inline-block cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-sky-500/60"
            >
              Import a backup file
            </label>
            <input
              id="import-backup"
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                void onPickFile(file);
                e.target.value = '';
              }}
            />
          </div>
          {backupMsg && (
            <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {backupMsg}
            </p>
          )}
          {importError && (
            <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {importError}
            </p>
          )}
          {pendingImport && (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
              <p className="font-semibold">Import {pendingImport.name}?</p>
              <p>
                {(() => {
                  const s = summarizeBackup(pendingImport.backup);
                  return `${s.progress} progress rows, ${s.sessions} sessions, ${s.customCards} custom cards, ${s.questionReports} error reports${
                    s.hasSettings ? ', and settings' : ''
                  }.`;
                })()}{' '}
                This replaces all current data on this device. The page reloads after import.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void confirmImport()}
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  Replace my data
                </button>
                <button type="button" onClick={() => setPendingImport(null)} className={smallBtn}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
