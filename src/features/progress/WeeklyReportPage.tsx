import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { loadProgressData, type ProgressData } from '../../lib/progressData';
import { localDateKey } from '../../lib/practiceEngine';
import {
  activityDateSet,
  buildDashboard,
  confusedPairs,
  formatDuration,
  rankWeakTopics,
  whyMissedBreakdown,
  WHY_MISSED_LABELS,
  type WhyCount,
} from '../../lib/analytics';
import {
  addDays,
  buildStudyPlan,
  dateKey,
  formatDayLabel,
  planDaysFrom,
} from '../../lib/studyPlanner';
import type { StudySession } from '../../lib/schemas';

function WhyRows({ counts }: { counts: WhyCount[] }) {
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  if (total === 0) return <p className="text-sm text-slate-600">No "why missed" tags yet.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {counts.map((c) => (
        <li key={c.why} className="flex justify-between gap-4">
          <span>{WHY_MISSED_LABELS[c.why]}</span>
          <span className="font-semibold">
            {c.count} ({Math.round((c.count / total) * 100)}%)
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function WeeklyReportPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const weeklyHours = useSettings((s) => s.weeklyHours);
  const examDate = useSettings((s) => s.examDate);
  const plannerStartDate = useSettings((s) => s.plannerStartDate);
  const targetScore = useSettings((s) => s.mockTargetScore);
  const bp = getBlueprint(blueprintVersion);
  const [data, setData] = useState<ProgressData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadProgressData()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const report = useMemo(() => {
    if (!data) return null;
    const now = new Date();
    const todayKey = dateKey(now);
    const weekStart = addDays(todayKey, -6);
    const dashboard = buildDashboard({ progress: data.progress, sessions: data.sessions, blueprint: bp, now });
    const weak = rankWeakTopics({ progress: data.progress, blueprint: bp, now }).slice(0, 5);
    const why = whyMissedBreakdown(data.progress);
    const confused = confusedPairs(data.progress, 3);
    const activityDates = activityDateSet(data.progress, data.sessions);
    const plan = buildStudyPlan({
      examDate,
      weeklyHours,
      selectedBlueprint: blueprintVersion,
      today: now,
      plannerStartDate,
      activityDates,
    });
    const planWindow = plan ? planDaysFrom(plan, todayKey, 7) : [];
    const weekSessions = data.sessions.filter((s) => {
      const key = localDateKey(new Date(s.startedAt));
      return key >= weekStart && key <= todayKey;
    });
    const weekMinutes = Math.round(weekSessions.reduce((sum, s) => sum + (s.durationMs ?? 0), 0) / 60_000);
    const mocks: StudySession[] = weekSessions.filter((s) => s.kind === 'mock');
    const trendTarget = (days: typeof dashboard.trend7) => {
      const attempted = days.reduce((sum, d) => sum + d.attempted, 0);
      const correct = days.reduce((sum, d) => sum + d.correct, 0);
      return { attempted, correct, accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : null };
    };
    return {
      now,
      todayKey,
      weekStart,
      dashboard,
      weak,
      why,
      confused,
      plan,
      planWindow,
      weekSessions,
      weekMinutes,
      mocks,
      weekScore: trendTarget(dashboard.trend7),
    };
  }, [data, bp, examDate, weeklyHours, blueprintVersion, plannerStartDate]);

  if (failed) {
    return (
      <div className="space-y-3">
        <Link to="/progress" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Progress
        </Link>
        <p className="text-sm text-rose-300">Could not load your progress data.</p>
      </div>
    );
  }

  if (!data || !report) {
    return (
      <div className="space-y-3">
        <Link to="/progress" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Progress
        </Link>
        <p className="text-sm text-slate-400">Loading your weekly report...</p>
      </div>
    );
  }

  const { dashboard, weak, why, confused, planWindow, weekScore, weekMinutes, mocks } = report;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link to="/progress" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Progress
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
        >
          Print or save as PDF
        </button>
      </div>

      <article className="print-sheet space-y-5 rounded-2xl border border-slate-300 bg-white p-5 text-slate-900">
        <header className="border-b border-slate-300 pb-3">
          <h2 className="text-xl font-bold">CCNA Reviewer — Weekly report</h2>
          <p className="mt-1 text-sm text-slate-600">
            Week: {formatDayLabel(report.weekStart)} to {formatDayLabel(report.todayKey)} · Blueprint {bp.version} ·
            Generated {formatDayLabel(report.todayKey)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Readiness estimate for study only. Cisco does not publish a passing score. Target: {targetScore}%.
          </p>
        </header>

        <section>
          <h3 className="text-base font-semibold">This week</h3>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-300 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Questions answered</p>
              <p className="mt-1 text-2xl font-bold">{weekScore.attempted}</p>
              <p className="text-xs text-slate-600">
                {weekScore.accuracy === null ? 'No answers' : `${weekScore.accuracy}% correct (${weekScore.correct})`}
              </p>
            </div>
            <div className="rounded-lg border border-slate-300 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Time studied</p>
              <p className="mt-1 text-2xl font-bold">{formatDuration(weekMinutes * 60_000)}</p>
              <p className="text-xs text-slate-600">{report.weekSessions.length} saved sessions</p>
            </div>
            <div className="rounded-lg border border-slate-300 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Streak</p>
              <p className="mt-1 text-2xl font-bold">
                {dashboard.streak} {dashboard.streak === 1 ? 'day' : 'days'}
              </p>
              <p className="text-xs text-slate-600">Days in a row with activity</p>
            </div>
            <div className="rounded-lg border border-slate-300 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Readiness estimate</p>
              <p className="mt-1 text-2xl font-bold">
                {dashboard.readiness === null ? '—' : `${dashboard.readiness}%`}
              </p>
              <p className="text-xs text-slate-600">Weighted by exam domain weights</p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-base font-semibold">Readiness by domain</h3>
          <table className="mt-2 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pr-2 font-semibold">Domain</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Weight</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Answers</th>
                <th className="py-1.5 text-right font-semibold">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.domains.map((d) => (
                <tr key={d.domainId} className="border-b border-slate-200">
                  <td className="py-1.5 pr-2">
                    {d.domainId} {d.name}
                  </td>
                  <td className="py-1.5 pr-2 text-right">{d.weight}%</td>
                  <td className="py-1.5 pr-2 text-right">{d.attempts}</td>
                  <td className="py-1.5 text-right font-semibold">
                    {d.accuracy === null ? 'No data' : `${d.accuracy}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="grid gap-5 sm:grid-cols-2">
          <div>
            <h3 className="text-base font-semibold">Weak topics</h3>
            {weak.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">No practice answers yet.</p>
            ) : (
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {weak.map((w) => (
                  <li key={w.topicId}>
                    <span className="font-semibold">
                      {w.topicId} {w.title}
                    </span>{' '}
                    — {w.accuracy}% accuracy, score {w.score.toFixed(2)}
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold">Why I missed it</h3>
              <div className="mt-1">
                <WhyRows counts={why} />
              </div>
            </div>
            {confused.length > 0 && (
              <div>
                <h3 className="text-base font-semibold">Most-confused pairs</h3>
                <ul className="mt-1 list-disc pl-5 text-sm">
                  {confused.map((pair) => (
                    <li key={pair.label}>
                      {pair.label} ({pair.count})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        <section>
          <h3 className="text-base font-semibold">Flashcards and mock exams</h3>
          <p className="mt-1 text-sm">
            Retention (all time):{' '}
            <span className="font-semibold">
              {dashboard.retentionRate === null ? 'No card reviews yet' : `${dashboard.retentionRate}%`}
            </span>{' '}
            over {dashboard.cardsReviewed} reviews of {dashboard.cardsStudied} cards.
          </p>
          {mocks.length > 0 ? (
            <ul className="mt-1 list-disc pl-5 text-sm">
              {mocks.map((m) => (
                <li key={m.id}>
                  {formatDayLabel(localDateKey(new Date(m.startedAt)))}: {m.itemsCorrect} correct
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-600">No mock exam this week.</p>
          )}
        </section>

        <section>
          <h3 className="text-base font-semibold">Study plan: next 7 days</h3>
          {planWindow.length === 0 ? (
            <p className="mt-1 text-sm text-slate-600">
              No plan yet. Set an exam date and weekly hours on the Progress page.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {planWindow.map((day) => (
                <li key={day.date} className="flex gap-2">
                  <span className="w-28 shrink-0 font-semibold">{formatDayLabel(day.date)}</span>
                  <span>
                    {day.title}
                    {day.minutes > 0 ? ` (${formatDuration(day.minutes * 60_000)})` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <footer className="border-t border-slate-300 pt-3 text-xs text-slate-500">
          All data stays on this device. Study aid only. Not affiliated with or endorsed by Cisco Systems, Inc.
        </footer>
      </article>
    </div>
  );
}
