import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { countdownState, needsV11Warning, V2_0_FIRST_EXAM_DATE } from '../../lib/examRules';
import { getBlueprint } from '../../lib/blueprints';
import { builtinFlashcards } from '../../lib/flashcards';
import { useFlashcardProgress } from '../../lib/flashcardProgress';
import { useCustomCards } from '../../lib/customCards';
import { buildQueue, countIntroducedToday } from '../../lib/flashcardQueue';

export default function HomePage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const examDate = useSettings((s) => s.examDate);
  const bp = getBlueprint(blueprintVersion);
  const countdown = countdownState(examDate);
  const warn = needsV11Warning(blueprintVersion, examDate);
  const entries = useFlashcardProgress((s) => s.entries);
  const loadProgress = useFlashcardProgress((s) => s.load);
  const customCards = useCustomCards((s) => s.cards);
  const loadCustom = useCustomCards((s) => s.load);
  const newCardsPerDay = useSettings((s) => s.newCardsPerDay);

  useEffect(() => {
    void loadProgress();
    void loadCustom();
  }, [loadProgress, loadCustom]);

  const now = new Date();
  const queue = buildQueue([...builtinFlashcards, ...customCards], entries, {
    newPerDay: newCardsPerDay,
    introducedToday: countIntroducedToday(entries, now),
    now,
  });
  const dueToday = queue.dueCount + queue.newCount;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-400">Exam countdown</p>
        {countdown.kind === 'no-date' && (
          <>
            <p className="mt-2 text-2xl font-bold text-slate-50">No exam date yet</p>
            <p className="mt-1 text-sm text-slate-400">Set your exam date in Settings to see a countdown.</p>
            <Link
              to="/settings"
              className="mt-4 inline-block rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
            >
              Open Settings
            </Link>
          </>
        )}
        {countdown.kind === 'past' && (
          <>
            <p className="mt-2 text-2xl font-bold text-slate-50">Exam date has passed</p>
            <p className="mt-1 text-sm text-slate-400">Update your exam date in Settings.</p>
          </>
        )}
        {countdown.kind === 'today' && (
          <>
            <p className="mt-2 text-3xl font-bold text-emerald-400">Exam is today</p>
            <p className="mt-1 text-sm text-slate-400">Good luck. Take one slow review pass.</p>
          </>
        )}
        {countdown.kind === 'future' && (
          <>
            <p className="mt-2 text-4xl font-bold text-slate-50">
              {countdown.days} <span className="text-lg font-semibold text-slate-400">days left</span>
            </p>
            <p className="mt-1 text-sm text-slate-400">Exam date: {examDate}</p>
          </>
        )}
        {warn && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-200"
          >
            Blueprint v1.1 ends on 2 Feb 2027. Your exam date is on or after {V2_0_FIRST_EXAM_DATE}, so switch to
            v2.0 in Settings.
          </p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Link
          to="/flashcards"
          className="rounded-2xl border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Due today</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{dueToday}</p>
          <p className="text-xs text-slate-500">
            {dueToday > 0 ? `${queue.dueCount} review · ${queue.newCount} new` : 'No flashcards due today'}
          </p>
        </Link>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Blueprint</p>
          <p className="mt-1 text-2xl font-bold text-slate-50">{bp.version}</p>
          <p className="text-xs text-slate-500">
            {bp.domains.length} domains, {bp.topics.length} topics
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-base font-semibold text-slate-50">Start here</h2>
        <p className="mt-1 text-sm text-slate-400">
          Learn mode has Domain 2 (Switching) and Domain 3 (IP Routing) lessons and cheat sheets. Flashcards have 400 cards
          for Domains 2, 3 and 4 (Switching; IP Routing; Network Services and Security). Practice has 285 questions for
          Domains 1, 2 and 3. Mock exam has a timed
          simulator with readiness estimate and answer review. Subnetting trainer has infinite IPv4 and IPv6 drills
          with worked solutions. Labs has 12 command-line and troubleshooting scenarios. AI practice has Domain 5
          (v2.0) drills: prompt selection, AI output review, syslog parsing, SNMP and management flash modules, and
          a mini Ansible lab. Progress has a readiness dashboard, topic heatmap, error analysis, study planner,
          backup export and import, and a printable weekly report.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            to="/learn"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Learn
          </Link>
          <Link
            to="/flashcards"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Flashcards
          </Link>
          <Link
            to="/practice"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Practice
          </Link>
          <Link
            to="/exam"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Mock exam
          </Link>
          <Link
            to="/subnetting"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Subnetting trainer
          </Link>
          <Link
            to="/labs"
            className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Labs
          </Link>
          <Link
            to="/ai"
            className="col-span-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            AI practice
          </Link>
        </div>
      </section>
    </div>
  );
}
