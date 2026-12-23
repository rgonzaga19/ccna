import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { listMockAttempts, readMockMeta } from '../../lib/mockExamHistory';
import {
  EXAM_DURATION_MINUTES,
  EXAM_LENGTH_OPTIONS,
  examDurationMinutes,
  examLengthLabel,
  examQuestionCount,
  performanceTaskCount,
  type ExamLength,
} from '../../lib/mockExam';
import type { StudySession } from '../../lib/schemas';

const startCls =
  'block w-full rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300';

export default function ExamPage() {
  const navigate = useNavigate();
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const fullLength = useSettings((s) => s.mockFullLength);
  const targetScore = useSettings((s) => s.mockTargetScore);
  const bp = getBlueprint(blueprintVersion);
  const [length, setLength] = useState<ExamLength>('full');
  const [history, setHistory] = useState<StudySession[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    listMockAttempts()
      .then((rows) => {
        if (!cancelled) setHistory(rows);
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const questionCount = examQuestionCount(length, fullLength);
  const minutes = examDurationMinutes(length);
  const perfCount = performanceTaskCount(length);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-50">Mock exam</h2>
          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
            Blueprint {bp.version}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Timed exam simulator with a {EXAM_DURATION_MINUTES}-minute countdown for a Full exam. No pause, one question
          at a time, and no instant feedback. Your result is a readiness estimate only.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Cisco does not publish a passing score. The target score ({targetScore}%) is your own study goal. Change it in{' '}
          <Link to="/settings" className="text-sky-400 underline hover:text-sky-300">
            Settings
          </Link>
          .
        </p>
        {blueprintVersion === 'v1.1' && (
          <p role="note" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            Your blueprint is v1.1, so this exam uses the v1.1 domain weights. The current question bank only has
            v2.0 Domains 1 and 2 questions. Missing domain slots are filled from the available questions.
          </p>
        )}
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="exam-setup-heading">
        <h3 id="exam-setup-heading" className="text-sm font-semibold text-slate-100">
          Exam setup
        </h3>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400">Length</legend>
          {EXAM_LENGTH_OPTIONS.map((option) => {
            const selected = length === option.value;
            const count = examQuestionCount(option.value, fullLength);
            const mins = examDurationMinutes(option.value);
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  selected ? 'border-sky-500 bg-sky-500/10' : 'border-slate-700 bg-slate-800/40 hover:border-slate-500'
                }`}
              >
                <input
                  type="radio"
                  name="exam-length"
                  value={option.value}
                  checked={selected}
                  onChange={() => setLength(option.value)}
                  className="mt-1 h-4 w-4 accent-sky-500"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-100">
                    {option.label} ({count} questions · {mins} min)
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-400">{option.description}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-400">
          <li>Countdown runs from the start. There is no pause. When time reaches zero, the exam submits.</li>
          <li>Flag questions for review and check unanswered and flagged items before you submit.</li>
          <li>
            {perfCount} performance-based task{perfCount === 1 ? '' : 's'} (CLI or exhibit) at the end. These are
            placeholders and are not graded in this build.
          </li>
          <li>Questions from your last 2 mock attempts are skipped unless the question pool runs out.</li>
          <li>Domain mix follows the {bp.version} weights: {bp.domains.map((d) => `${d.weight}%`).join(' / ')}.</li>
        </ul>

        <button type="button" onClick={() => navigate(`/exam/session?length=${length}`)} className={startCls}>
          Start {examLengthLabel(length)} mock exam ({questionCount} questions · {minutes} min)
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="exam-history-heading">
        <h3 id="exam-history-heading" className="text-sm font-semibold text-slate-100">
          Exam history
        </h3>
        {history === null ? (
          <p className="text-sm text-slate-400">Loading your exam history...</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-400">No mock exams yet. Your attempts are saved on this device.</p>
        ) : (
          <ul className="space-y-2">
            {history.map((session) => {
              const meta = readMockMeta(session);
              const total = meta?.questionIds.length ?? 0;
              const readiness = total > 0 ? Math.round(((session.itemsCorrect ?? 0) / total) * 100) : 0;
              return (
                <li key={session.id}>
                  <Link
                    to={`/exam/results/${encodeURIComponent(session.id)}`}
                    className="block rounded-xl border border-slate-700 bg-slate-800/40 p-3 transition-colors hover:border-sky-500/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100">
                        {meta ? examLengthLabel(meta.length) : 'Mock'} exam · {readiness}% readiness estimate
                      </span>
                      <span className="text-xs text-slate-400">
                        {session.itemsCorrect ?? 0} / {total} correct
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Date(session.startedAt).toLocaleString()} · blueprint {session.blueprintVersion} · View
                      results and answer review
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
