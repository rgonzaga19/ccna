import { useEffect, useState, type FormEvent } from 'react';
import {
  SUBNET_SKILLS,
  generateDrill,
  gradeDrill,
  type DrillGrade,
  type DrillProblem,
  type SubnetSkillId,
} from '../../lib/subnetting';
import { accuracyPercent, saveSubnetSession, useSubnetStats } from '../../lib/subnetStats';
import { useSettings } from '../../lib/settingsStore';

const TARGET_MS = 30_000;

const primaryBtn =
  'w-full rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300';
const smallBtn =
  'rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const inputCls =
  'w-full rounded-lg border bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none disabled:opacity-70';

type Phase = 'setup' | 'drill' | 'summary';
type Mode = 'practice' | 'speed';

interface SkillTally {
  attempted: number;
  correct: number;
  totalMs: number;
}

interface SessionState {
  id: string;
  startedAt: string;
  attempted: number;
  correct: number;
  totalMs: number;
  bySkill: Partial<Record<SubnetSkillId, SkillTally>>;
}

function skillLabel(skill: SubnetSkillId): string {
  return SUBNET_SKILLS.find((s) => s.id === skill)?.label ?? skill;
}

export default function SubnettingPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const stats = useSubnetStats((s) => s.stats);
  const recordStat = useSubnetStats((s) => s.record);

  const [phase, setPhase] = useState<Phase>('setup');
  const [mode, setMode] = useState<Mode>('practice');
  const [skillChoice, setSkillChoice] = useState<SubnetSkillId | 'all'>('all');

  const [problem, setProblem] = useState<DrillProblem | null>(null);
  const [problemIndex, setProblemIndex] = useState(0);
  const [response, setResponse] = useState<Record<string, string>>({});
  const [grade, setGrade] = useState<DrillGrade | null>(null);
  const [problemStart, setProblemStart] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [showBinary, setShowBinary] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [session, setSession] = useState<SessionState>({
    id: '',
    startedAt: '',
    attempted: 0,
    correct: 0,
    totalMs: 0,
    bySkill: {},
  });

  useEffect(() => {
    if (phase !== 'drill' || grade || !problem) return;
    const tick = () => setElapsedMs(Date.now() - problemStart);
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [phase, grade, problem, problemStart]);

  function nextProblem(skill: SubnetSkillId | 'all', fresh = false) {
    setProblem(generateDrill(skill));
    setResponse({});
    setGrade(null);
    setShowHint(false);
    setShowBinary(false);
    setElapsedMs(0);
    setProblemStart(Date.now());
    setProblemIndex((i) => (fresh ? 1 : i + 1));
  }

  function startSession() {
    const fresh: SessionState = {
      id: `subnet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      startedAt: new Date().toISOString(),
      attempted: 0,
      correct: 0,
      totalMs: 0,
      bySkill: {},
    };
    setSession(fresh);
    setStreak(0);
    setBestStreak(0);
    setPhase('drill');
    nextProblem(skillChoice, true);
  }

  function endSession() {
    setPhase('summary');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!problem) return;
    if (grade) {
      nextProblem(skillChoice);
      return;
    }
    const ms = Math.max(0, Date.now() - problemStart);
    const result = gradeDrill(problem, response);
    const nextStreak = result.correct ? streak + 1 : 0;
    setElapsedMs(ms);
    setGrade(result);
    setStreak(nextStreak);
    if (nextStreak > bestStreak) setBestStreak(nextStreak);
    recordStat(problem.skill, result.correct, ms, nextStreak);

    const prevTally = session.bySkill[problem.skill] ?? { attempted: 0, correct: 0, totalMs: 0 };
    const updated: SessionState = {
      ...session,
      attempted: session.attempted + 1,
      correct: session.correct + (result.correct ? 1 : 0),
      totalMs: session.totalMs + ms,
      bySkill: {
        ...session.bySkill,
        [problem.skill]: {
          attempted: prevTally.attempted + 1,
          correct: prevTally.correct + (result.correct ? 1 : 0),
          totalMs: prevTally.totalMs + ms,
        },
      },
    };
    setSession(updated);
    const now = new Date();
    void saveSubnetSession({
      id: updated.id,
      blueprintVersion,
      startedAt: updated.startedAt,
      endedAt: now.toISOString(),
      durationMs: now.getTime() - new Date(updated.startedAt).getTime(),
      itemsAttempted: updated.attempted,
      itemsCorrect: updated.correct,
      meta: { skills: Object.keys(updated.bySkill) },
    }).catch(() => {
      // Saving history is best-effort; the drill keeps working without IndexedDB.
    });
  }

  /* ---------------------------- Setup ---------------------------- */
  if (phase === 'setup') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-50">Subnetting trainer</h2>
          <p className="mt-1 text-sm text-slate-400">
            Infinite generated drills for subnetting and addressing (topics 1.3 and 1.4). Each problem has a worked
            solution, a magic number hint, and a binary view. All answers are computed by a tested library.
          </p>
        </div>

        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="drill-setup-heading">
          <h3 id="drill-setup-heading" className="text-sm font-semibold text-slate-100">
            Drill setup
          </h3>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400">Mode</legend>
            {(
              [
                { value: 'practice', label: 'Practice mode', desc: 'Take your time. Read the worked solution after each problem.' },
                { value: 'speed', label: 'Speed mode', desc: `Timer and streak. Target: under ${TARGET_MS / 1000} seconds per problem.` },
              ] as const
            ).map((option) => {
              const selected = mode === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                    selected ? 'border-sky-500 bg-sky-500/10' : 'border-slate-700 bg-slate-800/40 hover:border-slate-500'
                  }`}
                >
                  <input
                    type="radio"
                    name="drill-mode"
                    value={option.value}
                    checked={selected}
                    onChange={() => setMode(option.value)}
                    className="mt-1 h-4 w-4 accent-sky-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-100">{option.label}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{option.desc}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div>
            <label htmlFor="drill-skill" className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Skill
            </label>
            <select
              id="drill-skill"
              value={skillChoice}
              onChange={(e) => setSkillChoice(e.target.value as SubnetSkillId | 'all')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All skills (mixed)</option>
              {SUBNET_SKILLS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              {skillChoice === 'all'
                ? 'A random mix of all six skills.'
                : SUBNET_SKILLS.find((s) => s.id === skillChoice)?.description}
            </p>
          </div>

          <button type="button" onClick={startSession} className={primaryBtn}>
            Start {mode === 'speed' ? 'speed drill' : 'practice'}
          </button>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="skill-accuracy-heading">
          <h3 id="skill-accuracy-heading" className="text-sm font-semibold text-slate-100">
            Accuracy per skill
          </h3>
          <p className="text-xs text-slate-500">Saved on this device from your past drills.</p>
          <ul className="space-y-2">
            {SUBNET_SKILLS.map((s) => {
              const stat = stats[s.id];
              const acc = stat ? accuracyPercent(stat) : null;
              return (
                <li key={s.id} className="rounded-lg border border-slate-800 bg-slate-800/40 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-100">{s.label}</span>
                    <span className="text-xs text-slate-400">
                      {stat && acc !== null
                        ? `${acc}% · ${stat.correct}/${stat.attempts} · avg ${(stat.totalMs / stat.attempts / 1000).toFixed(1)} s · best streak ${stat.bestStreak}`
                        : 'No attempts yet'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-800" aria-hidden="true">
                    <div className="h-1.5 rounded-full bg-sky-500" style={{ width: `${acc ?? 0}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    );
  }

  /* ---------------------------- Summary ---------------------------- */
  if (phase === 'summary' || !problem) {
    const accuracy = session.attempted > 0 ? Math.round((session.correct / session.attempted) * 100) : 0;
    const avgSeconds = session.attempted > 0 ? session.totalMs / session.attempted / 1000 : 0;
    const skillIds = Object.keys(session.bySkill) as SubnetSkillId[];
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-50">Session summary</h2>
          <p className="mt-1 text-sm text-slate-400">Your drill results for this session.</p>
        </div>

        <section className="grid grid-cols-2 gap-3" aria-label="Session totals">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Accuracy</p>
            <p className="mt-1 text-3xl font-bold text-slate-50">{accuracy}%</p>
            <p className="text-xs text-slate-500">
              {session.correct} / {session.attempted} correct
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Avg time</p>
            <p className="mt-1 text-3xl font-bold text-slate-50">{avgSeconds.toFixed(1)} s</p>
            <p className="text-xs text-slate-500">Target: under {TARGET_MS / 1000} s · best streak {bestStreak}</p>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="session-skill-heading">
          <h3 id="session-skill-heading" className="text-sm font-semibold text-slate-100">
            This session by skill
          </h3>
          {skillIds.length === 0 ? (
            <p className="text-sm text-slate-400">No problems answered in this session.</p>
          ) : (
            <ul className="space-y-2">
              {skillIds.map((id) => {
                const tally = session.bySkill[id]!;
                const acc = Math.round((tally.correct / tally.attempted) * 100);
                return (
                  <li key={id} className="rounded-lg border border-slate-800 bg-slate-800/40 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-100">{skillLabel(id)}</span>
                      <span className="text-xs text-slate-400">
                        {acc}% · {tally.correct}/{tally.attempted} · avg {(tally.totalMs / tally.attempted / 1000).toFixed(1)} s
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-800" aria-hidden="true">
                      <div className="h-1.5 rounded-full bg-sky-500" style={{ width: `${acc}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <button type="button" onClick={() => setPhase('setup')} className={primaryBtn}>
          Back to setup
        </button>
      </div>
    );
  }

  /* ---------------------------- Drill ---------------------------- */
  const partsById = new Map((grade?.parts ?? []).map((p) => [p.id, p]));
  const overTarget = elapsedMs > TARGET_MS;
  const barWidth = Math.min(elapsedMs, TARGET_MS) / TARGET_MS * 100;
  const barColor = elapsedMs <= 20_000 ? 'bg-emerald-500' : elapsedMs <= TARGET_MS ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-slate-700 px-2.5 py-1 text-xs text-slate-300">
          Problem {problemIndex} · {skillLabel(problem.skill)}
        </span>
        <button type="button" onClick={endSession} className={smallBtn}>
          End session
        </button>
      </div>

      <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3" aria-label="Timer and streak">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-200">
            {mode === 'speed' ? 'Speed mode' : 'Practice mode'} · target under {TARGET_MS / 1000} s per problem
          </span>
          <span className={overTarget ? 'font-semibold text-rose-400' : 'font-semibold text-slate-200'}>
            {(elapsedMs / 1000).toFixed(1)} s
          </span>
        </div>
        <div
          className="h-2 rounded-full bg-slate-800"
          role="progressbar"
          aria-label="Time on this problem"
          aria-valuemin={0}
          aria-valuemax={TARGET_MS / 1000}
          aria-valuenow={Math.min(TARGET_MS / 1000, Math.round(elapsedMs / 1000))}
        >
          <div className={`h-2 rounded-full ${barColor}`} style={{ width: `${barWidth}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {overTarget
              ? `Over the ${TARGET_MS / 1000} s target. Slow down and check the magic number hint.`
              : 'Keep it under the target.'}
          </span>
          <span className="font-semibold text-slate-200">
            Streak: {streak} · Best: {bestStreak}
          </span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-base font-semibold text-slate-50">{problem.prompt}</h3>
          <ul className="space-y-1 rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-sm text-slate-200">
            {problem.given.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={showHint} onClick={() => setShowHint((v) => !v)} className={smallBtn}>
              Magic number hint
            </button>
            <button
              type="button"
              aria-pressed={showBinary}
              onClick={() => setShowBinary((v) => !v)}
              disabled={!problem.binary}
              className={smallBtn}
            >
              Binary view
            </button>
          </div>

          {showHint && (
            <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-100">{problem.magicHint}</p>
          )}

          {showBinary && problem.binary && (
            <div className="space-y-1 rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs">
              <p className="text-slate-400">{problem.binary.caption}</p>
              {problem.binary.rows.map((row) => (
                <div key={row.label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                  <span className="w-16 shrink-0 font-semibold text-slate-300">{row.label}</span>
                  <code className="break-all font-mono text-sky-200">{row.bits}</code>
                </div>
              ))}
            </div>
          )}
        </section>

        {problem.format === 'fields' ? (
          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
            {problem.fields.map((field) => {
              const part = partsById.get(field.id);
              const inputId = `drill-field-${field.id}`;
              const border = part ? (part.correct ? 'border-emerald-500/60' : 'border-rose-500/60') : 'border-slate-700';
              return (
                <div key={field.id}>
                  <label htmlFor={inputId} className="block text-xs font-semibold text-slate-300">
                    {field.label}
                  </label>
                  <input
                    id={inputId}
                    type="text"
                    value={response[field.id] ?? ''}
                    onChange={(e) => setResponse((r) => ({ ...r, [field.id]: e.target.value }))}
                    disabled={!!grade}
                    placeholder={field.placeholder}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className={`mt-1 ${inputCls} ${border}`}
                  />
                  {part && (
                    <p className={part.correct ? 'mt-1 text-xs text-emerald-400' : 'mt-1 text-xs text-rose-400'}>
                      {part.correct
                        ? `Correct — ${part.correctAnswer}`
                        : part.userAnswer === ''
                          ? `Blank. Correct answer: ${part.correctAnswer}`
                          : `Not correct (you typed ${part.userAnswer}). Correct answer: ${part.correctAnswer}`}
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        ) : (
          <fieldset className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <legend className="sr-only">Choose one answer</legend>
            {problem.choices.map((choice) => {
              const selected = response.choice === choice.id;
              const isAnswer = choice.id === problem.answerId;
              let cls = selected ? 'border-sky-500 bg-sky-500/10' : 'border-slate-700 bg-slate-800/40 hover:border-slate-500';
              if (grade) {
                if (isAnswer) cls = 'border-emerald-500 bg-emerald-500/10';
                else if (selected) cls = 'border-rose-500 bg-rose-500/10';
                else cls = 'border-slate-800 bg-slate-800/20';
              }
              return (
                <label
                  key={choice.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors ${cls}`}
                >
                  <input
                    type="radio"
                    name="drill-choice"
                    value={choice.id}
                    checked={selected}
                    disabled={!!grade}
                    onChange={() => setResponse({ choice: choice.id })}
                    className="mt-0.5 h-4 w-4 accent-sky-500"
                  />
                  <span className="text-slate-100">{choice.text}</span>
                </label>
              );
            })}
          </fieldset>
        )}

        {grade && (
          <div
            role="status"
            className={`rounded-xl border p-3 text-sm font-semibold ${
              grade.correct
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/50 bg-rose-500/10 text-rose-200'
            }`}
          >
            {grade.correct
              ? mode === 'speed'
                ? `Correct! Streak ${streak}.`
                : 'Correct.'
              : 'Not quite. Read the worked solution.'}
          </div>
        )}

        <button type="submit" className={primaryBtn}>
          {grade ? 'Next problem' : 'Check answer'}
        </button>
      </form>

      {grade && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="solution-heading">
          <h3 id="solution-heading" className="text-sm font-semibold text-slate-100">
            Worked solution
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-300">
            {problem.solution.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
