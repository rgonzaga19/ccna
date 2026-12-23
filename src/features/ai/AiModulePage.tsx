import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getAiModule,
  gradeAnsibleTask,
  gradeChoice,
  type ChoiceGrade,
} from '../../lib/aiContent';
import type {
  AnsibleModule,
  AnsibleTask,
  FlashCheck,
  FlashModule,
} from '../../lib/aiSchemas';
import { BackLink, ChoiceList, PageHeader, PracticeNote, TopicBadge, primaryBtn, smallBtn } from './ui';

export default function AiModulePage() {
  const { moduleId } = useParams();
  const module = moduleId ? getAiModule(moduleId) : undefined;

  if (!module) {
    return (
      <div className="space-y-3">
        <BackLink to="/ai/flash">All modules</BackLink>
        <h2 className="text-xl font-bold text-slate-50">Module not found</h2>
        <p className="text-sm text-slate-400">This module ID does not match any module in this build.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <BackLink to="/ai/flash">All modules</BackLink>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <TopicBadge topicId={module.topicId} />
        <span className="text-slate-500">{module.kind === 'flash' ? 'Flash module' : 'Mini lab'}</span>
      </div>
      <PageHeader title={module.title} intro={module.summary} />
      <PracticeNote>Original exam practice, not vendor documentation.</PracticeNote>
      {module.kind === 'flash' ? (
        <FlashModuleView module={module} />
      ) : (
        <AnsibleModuleView module={module} />
      )}
    </div>
  );
}

function FlashModuleView({ module }: { module: FlashModule }) {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const allShown = module.cards.every((c) => flipped[c.id]);

  return (
    <div className="space-y-4">
      <section className="space-y-3" aria-label="Cards">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-50">Cards</h3>
          <button
            type="button"
            className={smallBtn}
            onClick={() => {
              if (allShown) {
                setFlipped({});
              } else {
                const next: Record<string, boolean> = {};
                for (const c of module.cards) next[c.id] = true;
                setFlipped(next);
              }
            }}
          >
            {allShown ? 'Hide all answers' : 'Show all answers'}
          </button>
        </div>
        <ul className="space-y-2">
          {module.cards.map((card) => {
            const shown = Boolean(flipped[card.id]);
            return (
              <li key={card.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <p className="text-sm font-semibold text-slate-100">{card.front}</p>
                {shown ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.back}</p>
                ) : (
                  <p className="mt-2 text-xs italic text-slate-500">Try to recall the answer first.</p>
                )}
                <button
                  type="button"
                  aria-expanded={shown}
                  onClick={() => setFlipped((f) => ({ ...f, [card.id]: !shown }))}
                  className={`${smallBtn} mt-2`}
                >
                  {shown ? 'Hide answer' : 'Show answer'}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3" aria-label="Quick checks">
        <h3 className="text-base font-semibold text-slate-50">Quick checks</h3>
        {module.checks.map((check, i) => (
          <FlashCheckCard key={check.id} check={check} index={i} total={module.checks.length} />
        ))}
      </section>
    </div>
  );
}

function FlashCheckCard({ check, index, total }: { check: FlashCheck; index: number; total: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<ChoiceGrade | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setResult(gradeChoice(check.options, check.answerId, selected));
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"
      aria-label={`Check ${index + 1}`}
    >
      <p className="text-[11px] font-semibold text-sky-300">
        Check {index + 1} of {total}
      </p>
      <h4 className="text-sm font-medium leading-relaxed text-slate-100">{check.prompt}</h4>
      <ChoiceList
        options={check.options}
        name={`flash-${check.id}`}
        selected={selected}
        onSelect={setSelected}
        result={result ? { answerId: result.answerId, chosenId: selected, correct: result.correct } : null}
        disabled={result !== null}
      />
      {result === null ? (
        <button type="submit" disabled={!selected} className={`${primaryBtn} w-full`}>
          Check answer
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
            <p className="text-slate-200">
              <span className="font-semibold">Correct answer:</span> {result.answerText}
            </p>
          )}
          <p className="text-slate-200">{check.explanation}</p>
          <button
            type="button"
            className={smallBtn}
            onClick={() => {
              setSelected(null);
              setResult(null);
            }}
          >
            Try again
          </button>
        </div>
      )}
    </form>
  );
}

function AnsibleModuleView({ module }: { module: AnsibleModule }) {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-sm font-semibold text-slate-100">How to read a playbook</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">{module.intro}</p>
      </section>
      {module.tip && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-100">
          {module.tip}
        </p>
      )}
      {module.tasks.map((task, i) => (
        <AnsibleTaskCard key={task.id} task={task} index={i} total={module.tasks.length} />
      ))}
      <p className="text-xs text-slate-500">
        This is a reading exercise, not a live lab. You can use the full labs for IOS practice: <Link to="/labs" className="text-sky-400 hover:text-sky-300">open Labs</Link>.
      </p>
    </div>
  );
}

function AnsibleTaskCard({ task, index, total }: { task: AnsibleTask; index: number; total: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<ChoiceGrade | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setResult(gradeAnsibleTask(task, selected));
  }

  function reset() {
    setSelected(null);
    setResult(null);
  }

  const modeStyle =
    task.mode === 'predict'
      ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
      : 'border-amber-500/50 bg-amber-500/10 text-amber-300';

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby={`${task.id}-title`}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-sky-300">
          Task {index + 1} of {total}
        </span>
        <span className={`rounded-full border px-2 py-0.5 font-semibold ${modeStyle}`}>
          {task.mode === 'predict' ? 'Predict' : 'Fix'}
        </span>
      </div>
      <h3 id={`${task.id}-title`} className="text-base font-semibold text-slate-50">
        {task.title}
      </h3>

      <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Playbook</p>
        <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">
          <code>{task.playbook}</code>
        </pre>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm font-medium leading-relaxed text-slate-100">{task.question}</p>
        <ChoiceList
          options={task.options}
          name={`ansible-${task.id}`}
          selected={selected}
          onSelect={setSelected}
          result={result ? { answerId: result.answerId, chosenId: selected, correct: result.correct } : null}
          disabled={result !== null}
          mono
        />
        {result === null ? (
          <button type="submit" disabled={!selected} className={`${primaryBtn} w-full`}>
            Check answer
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
              <p className="whitespace-pre-wrap text-xs text-slate-200">
                <span className="font-semibold text-sm">Correct answer:</span>
                {'\n'}
                {result.answerText}
              </p>
            )}
            <p className="text-slate-200">{task.explanation}</p>
            <button type="button" onClick={reset} className={smallBtn}>
              Try again
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
