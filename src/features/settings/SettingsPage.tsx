import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { blueprintList } from '../../lib/blueprints';
import {
  countdownState,
  needsV11Warning,
  V1_1_LAST_EXAM_DATE,
  V2_0_FIRST_EXAM_DATE,
} from '../../lib/examRules';
import type { BlueprintVersion } from '../../lib/schemas';
import {
  DEFAULT_TARGET_SCORE,
  MAX_FULL_EXAM_QUESTIONS,
  MIN_FULL_EXAM_QUESTIONS,
} from '../../lib/mockExam';
import { requestReminderPermission } from '../../lib/reminders';

export default function SettingsPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const examDate = useSettings((s) => s.examDate);
  const setBlueprintVersion = useSettings((s) => s.setBlueprintVersion);
  const setExamDate = useSettings((s) => s.setExamDate);
  const newCardsPerDay = useSettings((s) => s.newCardsPerDay);
  const setNewCardsPerDay = useSettings((s) => s.setNewCardsPerDay);
  const mockFullLength = useSettings((s) => s.mockFullLength);
  const setMockFullLength = useSettings((s) => s.setMockFullLength);
  const mockTargetScore = useSettings((s) => s.mockTargetScore);
  const setMockTargetScore = useSettings((s) => s.setMockTargetScore);
  const reminderEnabled = useSettings((s) => s.reminderEnabled);
  const setReminderEnabled = useSettings((s) => s.setReminderEnabled);
  const reminderTime = useSettings((s) => s.reminderTime);
  const setReminderTime = useSettings((s) => s.setReminderTime);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const onToggleReminder = async (checked: boolean) => {
    if (!checked) {
      setReminderEnabled(false);
      setReminderMsg(null);
      return;
    }
    const result = await requestReminderPermission();
    if (result === 'granted') {
      setReminderEnabled(true);
      setReminderMsg(`Daily reminder is on for ${reminderTime}, while the app is open.`);
    } else if (result === 'denied') {
      setReminderEnabled(false);
      setReminderMsg('Notifications are blocked in this browser. Allow them in your browser site settings, then try again.');
    } else if (result === 'default') {
      setReminderEnabled(false);
      setReminderMsg('The browser did not answer the notification request. Allow notifications for this site, then try again.');
    } else {
      setReminderEnabled(false);
      setReminderMsg('This browser does not support local notifications.');
    }
  };

  const countdown = countdownState(examDate);
  const warn = needsV11Warning(blueprintVersion, examDate);

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-slate-50">Settings</h2>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Exam blueprint</h3>
        <p className="mt-1 text-xs text-slate-500">
          v2.0 is the default. v1.1 is available only for exams taken on or before {V1_1_LAST_EXAM_DATE}.
        </p>
        <fieldset className="mt-4 space-y-3">
          <legend className="sr-only">Choose a blueprint version</legend>
          {blueprintList.map((bp) => {
            const selected = bp.version === blueprintVersion;
            return (
              <label
                key={bp.version}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  selected
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-slate-700 bg-slate-800/40 hover:border-slate-500'
                }`}
              >
                <input
                  type="radio"
                  name="blueprint"
                  value={bp.version}
                  checked={selected}
                  onChange={() => setBlueprintVersion(bp.version as BlueprintVersion)}
                  className="mt-1 h-4 w-4 accent-sky-500"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-100">
                    {bp.version}
                    {bp.version === 'v2.0' ? ' (default)' : ''}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-400">
                    {bp.domains.length} domains, {bp.topics.length} topics. Effective {bp.effectiveFrom}
                    {bp.lastExamDate ? `, last exam date ${bp.lastExamDate}` : `, first exam date ${V2_0_FIRST_EXAM_DATE}`}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <label htmlFor="exam-date" className="block text-sm font-semibold uppercase tracking-wide text-slate-400">
          Exam date
        </label>
        <input
          id="exam-date"
          type="date"
          value={examDate ?? ''}
          onChange={(e) => setExamDate(e.target.value || null)}
          className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
        />
        {examDate && (
          <button
            type="button"
            onClick={() => setExamDate(null)}
            className="mt-2 text-xs font-semibold text-sky-400 underline hover:text-sky-300"
          >
            Clear exam date
          </button>
        )}
        <div className="mt-4 rounded-xl bg-slate-800/60 p-3 text-sm">
          {countdown.kind === 'no-date' && <p className="text-slate-400">No exam date set.</p>}
          {countdown.kind === 'past' && <p className="text-slate-300">This date is in the past.</p>}
          {countdown.kind === 'today' && <p className="font-semibold text-emerald-400">Exam is today.</p>}
          {countdown.kind === 'future' && (
            <p className="text-slate-200">
              <span className="text-lg font-bold text-slate-50">{countdown.days}</span> days until your exam.
            </p>
          )}
        </div>
        {warn && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-200"
          >
            You selected blueprint v1.1, but your exam date is on or after {V2_0_FIRST_EXAM_DATE}. v1.1 is no longer
            available on that date. Switch to v2.0.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <label htmlFor="new-cards-per-day" className="block text-sm font-semibold uppercase tracking-wide text-slate-400">
          New flashcards per day
        </label>
        <input
          id="new-cards-per-day"
          type="number"
          min={0}
          max={200}
          step={1}
          value={newCardsPerDay}
          onChange={(e) => setNewCardsPerDay(Number(e.target.value))}
          className="mt-3 w-28 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
        />
        <p className="mt-2 text-xs text-slate-500">
          Default 15. Each day, the flashcard queue adds this many new cards after your due cards. Cards you already
          learned are not capped by this limit.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Mock exam</h3>
        <div className="mt-4">
          <label htmlFor="mock-full-length" className="block text-xs font-semibold text-slate-300">
            Full exam length (questions)
          </label>
          <input
            id="mock-full-length"
            type="number"
            min={MIN_FULL_EXAM_QUESTIONS}
            max={MAX_FULL_EXAM_QUESTIONS}
            step={1}
            value={mockFullLength}
            onChange={(e) => setMockFullLength(Number(e.target.value))}
            className="mt-2 w-28 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
          <p className="mt-2 text-xs text-slate-500">
            Default 100. Cisco publishes no official question count, so you can set the Full length from{' '}
            {MIN_FULL_EXAM_QUESTIONS} to {MAX_FULL_EXAM_QUESTIONS}. Half is 50 questions and Sprint is 25.
          </p>
        </div>
        <div className="mt-5">
          <label htmlFor="mock-target-score" className="block text-xs font-semibold text-slate-300">
            Target score (%)
          </label>
          <input
            id="mock-target-score"
            type="number"
            min={1}
            max={100}
            step={1}
            value={mockTargetScore}
            onChange={(e) => setMockTargetScore(Number(e.target.value))}
            className="mt-2 w-28 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
          <p className="mt-2 text-xs text-slate-500">
            Default {DEFAULT_TARGET_SCORE}%. The result screen compares your readiness estimate with this target.
            Cisco does not publish a passing score.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Daily review reminder</h3>
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={reminderEnabled}
            onChange={(e) => void onToggleReminder(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-sky-500"
          />
          <span>
            Remind me to review every day
            <span className="mt-0.5 block text-xs text-slate-500">
              Opt-in. This build has no backend and no push service, so a reminder fires only while the app is open in
              your browser.
            </span>
          </span>
        </label>
        <div className="mt-4">
          <label htmlFor="reminder-time" className="block text-xs font-semibold text-slate-300">
            Reminder time
          </label>
          <input
            id="reminder-time"
            type="time"
            value={reminderTime}
            disabled={!reminderEnabled}
            onChange={(e) => setReminderTime(e.target.value || '19:00')}
            className="mt-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-50"
          />
        </div>
        {reminderMsg && (
          <p role="status" className="mt-3 rounded-lg border border-slate-700 bg-slate-800/60 p-3 text-xs text-slate-300">
            {reminderMsg}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Privacy</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          All progress stays on this device. The app has no account and no backend. Your data is stored in your
          browser only. Nothing is uploaded. Use{' '}
          <Link to="/progress" className="text-sky-400 underline hover:text-sky-300">
            Progress
          </Link>{' '}
          to export a JSON backup, import it on another device, or print a weekly report.
        </p>
      </section>
    </div>
  );
}
