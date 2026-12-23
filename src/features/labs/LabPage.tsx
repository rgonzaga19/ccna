import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { promptFor, type CliMode } from '../../lib/ios';
import { completeCommand, executeCommand } from '../../lib/iosCli';
import {
  LAB_TYPE_LABELS,
  buildLabRuntime,
  diffWithSolution,
  gradeInterpret,
  getLab,
  validateLab,
  type DeviceDiff,
  type InterpretResult,
  type LabValidation,
  type SimLab,
} from '../../lib/labs';

const HINT_LABELS = ['Nudge', 'Specific', 'Solution'];

const TYPE_STYLES: Record<SimLab['type'], string> = {
  configure: 'border-sky-500/50 bg-sky-500/10 text-sky-300',
  troubleshoot: 'border-amber-500/50 bg-amber-500/10 text-amber-300',
  interpret: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
};

const smallBtn =
  'rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const primaryBtn =
  'rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-40';

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function LabHeader({ lab }: { lab: SimLab }) {
  return (
    <div className="space-y-2">
      <Link
        to="/labs"
        className="inline-block text-xs font-semibold text-sky-400 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        ← All labs
      </Link>
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded-full border px-2 py-0.5 font-semibold ${TYPE_STYLES[lab.type]}`}>
          {LAB_TYPE_LABELS[lab.type]}
        </span>
        <span className="text-slate-400">Topic {lab.topicId}</span>
        <span className="text-slate-500">Level {lab.difficulty}</span>
      </div>
      <h2 className="text-xl font-bold text-slate-50">{lab.title}</h2>
      <p className="text-sm text-slate-400">{lab.summary}</p>
      <p
        role="note"
        className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs font-medium text-amber-200"
      >
        Simulator. Behavior is simplified; real IOS may differ.
      </p>
    </div>
  );
}

function HintsSection({ hints, revealed, onReveal }: { hints: string[]; revealed: number; onReveal: () => void }) {
  if (hints.length === 0) return null;
  return (
    <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-label="Hint ladder">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">Hints</h3>
        {revealed < hints.length && (
          <button type="button" onClick={onReveal} className={smallBtn}>
            Show hint {revealed + 1} of {hints.length} ({HINT_LABELS[Math.min(revealed, HINT_LABELS.length - 1)]})
          </button>
        )}
      </div>
      {revealed === 0 && <p className="text-xs text-slate-500">Try the lab first. Reveal hints one at a time.</p>}
      <ol className="space-y-2">
        {hints.slice(0, revealed).map((hint, i) => (
          <li key={i} className="rounded-xl border border-slate-700 bg-slate-950/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
              {HINT_LABELS[Math.min(i, HINT_LABELS.length - 1)]}
            </p>
            <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">
              {hint}
            </pre>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function LabPage() {
  const { labId } = useParams();
  const lab = labId ? getLab(labId) : undefined;

  if (!lab) {
    return (
      <div className="space-y-3">
        <Link to="/labs" className="text-xs font-semibold text-sky-400 hover:text-sky-300">
          ← All labs
        </Link>
        <h2 className="text-xl font-bold text-slate-50">Lab not found</h2>
        <p className="text-sm text-slate-400">This lab ID does not match any lab in this build.</p>
      </div>
    );
  }
  return lab.type === 'interpret' ? <InterpretLab key={lab.id} lab={lab} /> : <CliLab key={lab.id} lab={lab} />;
}

/* ------------------------------------------------------------------ */
/* Interpret labs                                                      */
/* ------------------------------------------------------------------ */

function InterpretLab({ lab }: { lab: SimLab }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<InterpretResult | null>(null);
  const [revealed, setRevealed] = useState(0);
  const data = lab.interpret!;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setResult(gradeInterpret(lab, selected));
  }

  function reset() {
    setSelected(null);
    setResult(null);
  }

  const whyWrong = result && !result.correct && selected ? data.whyWrong?.[selected] : undefined;

  return (
    <div className="space-y-4">
      <LabHeader lab={lab} />
      <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-label="Exhibit">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Exhibit</h3>
        <pre className="overflow-x-auto rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-snug text-slate-200">
          <code>{lab.exhibit}</code>
        </pre>
      </section>

      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-medium leading-relaxed text-slate-100">{data.question}</h3>
        <fieldset className="space-y-2" disabled={result !== null}>
          <legend className="sr-only">Choose one answer</legend>
          {data.options.map((opt) => {
            const checked = selected === opt.id;
            const isAnswer = result !== null && opt.id === data.answerId;
            const isWrongPick = result !== null && checked && !result.correct;
            return (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${
                  isAnswer
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-100'
                    : isWrongPick
                      ? 'border-rose-500 bg-rose-500/10 text-rose-100'
                      : checked
                        ? 'border-sky-500 bg-sky-500/10 text-slate-100'
                        : 'border-slate-700 bg-slate-950/40 text-slate-200 hover:border-slate-500'
                }`}
              >
                <input
                  type="radio"
                  name={`interpret-${lab.id}`}
                  value={opt.id}
                  checked={checked}
                  onChange={() => setSelected(opt.id)}
                  className="mt-0.5 h-4 w-4 accent-sky-500"
                />
                <span>{opt.text}</span>
              </label>
            );
          })}
        </fieldset>

        {result === null ? (
          <button type="submit" disabled={!selected} className={`${primaryBtn} w-full`}>
            Submit answer
          </button>
        ) : (
          <div
            role="status"
            className={`space-y-2 rounded-xl border p-3 text-sm ${
              result.correct
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-100'
                : 'border-rose-500/50 bg-rose-500/10 text-rose-100'
            }`}
          >
            <p className="font-semibold">{result.correct ? 'Correct.' : 'Not correct.'}</p>
            {!result.correct && (
              <p>
                <span className="font-semibold">Correct answer:</span> {result.correctAnswerText}
              </p>
            )}
            {whyWrong && <p className="text-rose-100/90">{whyWrong}</p>}
            <p className="text-slate-200">{result.explanation}</p>
            <button type="button" onClick={reset} className={smallBtn}>
              Try again
            </button>
          </div>
        )}
      </form>

      <HintsSection hints={lab.hints} revealed={revealed} onReveal={() => setRevealed((n) => Math.min(lab.hints.length, n + 1))} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CLI labs                                                            */
/* ------------------------------------------------------------------ */

interface HistoryEntry {
  id: number;
  prompt: string;
  command: string;
  output: string;
}

interface DeviceSession {
  mode: CliMode;
  history: HistoryEntry[];
  input: string;
}

function initialSessions(lab: SimLab): Record<string, DeviceSession> {
  const out: Record<string, DeviceSession> = {};
  for (const d of lab.devices) out[d.name] = { mode: { kind: 'user' }, history: [], input: '' };
  return out;
}

function CliLab({ lab }: { lab: SimLab }) {
  const [runtime, setRuntime] = useState(() => buildLabRuntime(lab));
  const [sessions, setSessions] = useState<Record<string, DeviceSession>>(() => initialSessions(lab));
  const [activeDevice, setActiveDevice] = useState(() => lab.devices[0]?.name ?? '');
  const [result, setResult] = useState<LabValidation | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [showDiff, setShowDiff] = useState(false);
  const [timerOn, setTimerOn] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const startedAtRef = useRef(Date.now());
  const entryIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const session = sessions[activeDevice];
  const device = runtime.devices[activeDevice];
  const prompt = device && session ? promptFor(device, session.mode) : '';

  useEffect(() => {
    if (!timerOn) return;
    const tick = () => setElapsedMs(Date.now() - startedAtRef.current);
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [timerOn]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [sessions, activeDevice]);

  const diffs: DeviceDiff[] = useMemo(
    () => (showDiff ? diffWithSolution(lab, runtime) : []),
    [showDiff, lab, runtime],
  );

  function updateSession(name: string, patch: Partial<DeviceSession>) {
    setSessions((prev) => ({ ...prev, [name]: { ...prev[name], ...patch } }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    const command = session.input;
    const currentPrompt = prompt;
    const res = executeCommand(runtime, activeDevice, session.mode, command);
    entryIdRef.current += 1;
    const entry: HistoryEntry = {
      id: entryIdRef.current,
      prompt: currentPrompt,
      command,
      output: res.output,
    };
    setRuntime(res.runtime);
    updateSession(activeDevice, { mode: res.mode, input: '', history: [...session.history, entry] });
    setResult(null);
    setShowDiff(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!session) return;
      const completed = completeCommand(runtime, session.mode, session.input);
      if (completed !== session.input) updateSession(activeDevice, { input: completed });
    }
  }

  function switchDevice(name: string) {
    setActiveDevice(name);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function checkWork() {
    setResult(validateLab(lab, runtime));
  }

  function resetLab() {
    setRuntime(buildLabRuntime(lab));
    setSessions(initialSessions(lab));
    setResult(null);
    setShowDiff(false);
    setRevealed(0);
    startedAtRef.current = Date.now();
    setElapsedMs(0);
  }

  const passedCount = result ? result.checks.filter((c) => c.passed).length : 0;

  return (
    <div className="space-y-4">
      <LabHeader lab={lab} />

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="objective-heading">
        <h3 id="objective-heading" className="text-sm font-semibold text-slate-100">
          Objective
        </h3>
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">{lab.objective}</p>
      </section>

      {/* Terminal */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950" aria-label="Terminal">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/70 p-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select device">
            {lab.devices.map((d) => (
              <button
                key={d.name}
                type="button"
                aria-pressed={activeDevice === d.name}
                onClick={() => switchDevice(d.name)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  activeDevice === d.name
                    ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={timerOn}
              onClick={() => setTimerOn((v) => !v)}
              className={smallBtn}
            >
              {timerOn ? `Timer ${formatElapsed(elapsedMs)}` : 'Start timer'}
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="max-h-[26rem] overflow-y-auto p-3 font-mono text-xs leading-relaxed sm:text-[13px]"
          aria-live="polite"
        >
          {session && session.history.length === 0 && (
            <p className="text-slate-500">
              Type a command and press Enter. Use ? for help (for example: sh?) and Tab to complete a command.
            </p>
          )}
          {session?.history.map((entry) => (
            <div key={entry.id} className="mb-1.5">
              <div className="break-words text-slate-100">
                <span className="text-emerald-400">{entry.prompt}</span> {entry.command}
              </div>
              {entry.output && (
                <pre className="whitespace-pre-wrap break-words text-slate-300">{entry.output}</pre>
              )}
            </div>
          ))}
          {session && (
            <form onSubmit={handleSubmit} className="flex items-center gap-1">
              <label htmlFor="cli-input" className="sr-only">
                Command for {activeDevice}
              </label>
              <span className="shrink-0 text-emerald-400" aria-hidden="true">
                {prompt}
              </span>
              <input
                id="cli-input"
                ref={inputRef}
                type="text"
                value={session.input}
                onChange={(e) => updateSession(activeDevice, { input: e.target.value })}
                onKeyDown={handleKeyDown}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="type a command"
                className="min-w-0 flex-1 bg-transparent font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none"
              />
              <button type="submit" className={smallBtn}>
                Run
              </button>
            </form>
          )}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={checkWork} className={primaryBtn}>
          Check my work
        </button>
        <button type="button" onClick={() => setShowDiff((v) => !v)} className={smallBtn} aria-expanded={showDiff}>
          {showDiff ? 'Hide solution diff' : 'Compare to solution'}
        </button>
        <button type="button" onClick={resetLab} className={smallBtn}>
          Reset lab
        </button>
      </div>

      {result && (
        <section
          role="status"
          className={`space-y-2 rounded-2xl border p-4 ${
            result.passed
              ? 'border-emerald-500/50 bg-emerald-500/10'
              : 'border-amber-500/50 bg-amber-500/10'
          }`}
          aria-label="Check results"
        >
          <p className={`text-sm font-semibold ${result.passed ? 'text-emerald-200' : 'text-amber-100'}`}>
            {result.passed
              ? 'Lab passed. All checks pass.'
              : `Not yet. ${passedCount} of ${result.checks.length} checks pass.`}
          </p>
          <ul className="space-y-1.5">
            {result.checks.map((c, i) => (
              <li key={i} className="text-xs">
                <span className={c.passed ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'}>
                  {c.passed ? 'PASS' : 'FAIL'}
                </span>{' '}
                <span className="text-slate-200">{c.label}</span>
                {!c.passed && <span className="block pl-10 text-slate-400">{c.detail}</span>}
              </li>
            ))}
          </ul>
          {result.passed && (
            <p className="text-xs text-emerald-100/90">
              Open "Compare to solution" to see the difference from the reference config.
            </p>
          )}
        </section>
      )}

      {showDiff && (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-label="Solution diff">
          <h3 className="text-sm font-semibold text-slate-100">Compare to solution</h3>
          {diffs.length === 0 ? (
            <p className="text-xs text-slate-400">Your running-config matches the reference solution on every device.</p>
          ) : (
            diffs.map((d) => (
              <div key={d.device} className="space-y-1 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
                <p className="font-mono text-xs font-semibold text-sky-300">{d.device}</p>
                {d.extra.map((line, i) => (
                  <p key={`e-${i}`} className="whitespace-pre-wrap break-words font-mono text-xs text-rose-300">
                    - {line.trim()}
                  </p>
                ))}
                {d.missing.map((line, i) => (
                  <p key={`m-${i}`} className="whitespace-pre-wrap break-words font-mono text-xs text-emerald-300">
                    + {line.trim()}
                  </p>
                ))}
              </div>
            ))
          )}
          {diffs.length > 0 && (
            <p className="text-[11px] text-slate-500">
              "-" lines are in your config but not in the solution. "+" lines are in the solution but not in your
              config.
            </p>
          )}
        </section>
      )}

      <HintsSection hints={lab.hints} revealed={revealed} onReveal={() => setRevealed((n) => Math.min(lab.hints.length, n + 1))} />
    </div>
  );
}
