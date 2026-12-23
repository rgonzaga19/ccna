import { useState, type FormEvent } from 'react';
import {
  gradePromptSelection,
  promptSelections,
  type ChoiceGrade,
} from '../../lib/aiContent';
import type { PromptSelectionItem } from '../../lib/aiSchemas';
import { BackLink, ChoiceList, PageHeader, PracticeNote, TopicBadge, primaryBtn, smallBtn } from './ui';

export default function PromptSelectionPage() {
  return (
    <div className="space-y-4">
      <BackLink to="/ai">AI practice</BackLink>
      <PageHeader
        eyebrow="Topic 5.2"
        title="Choose the best prompt"
        intro="For each network-operations task, pick the best prompt from the candidates. The best prompt classifies the data, names a persona, gives clear instructions, and sets an output format."
      />
      <PracticeNote>
        Original exam practice, not vendor documentation. A good prompt does not guarantee a correct answer. Check the
        output.
      </PracticeNote>
      {promptSelections.map((item, i) => (
        <PromptDrill key={item.id} item={item} index={i} total={promptSelections.length} />
      ))}
    </div>
  );
}

function PromptDrill({ item, index, total }: { item: PromptSelectionItem; index: number; total: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<ChoiceGrade | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setResult(gradePromptSelection(item, selected));
  }

  function reset() {
    setSelected(null);
    setResult(null);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby={`${item.id}-title`}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-sky-300">
          Prompt {index + 1} of {total}
        </span>
        <TopicBadge topicId={item.topicId} />
      </div>
      <h3 id={`${item.id}-title`} className="text-base font-semibold text-slate-50">
        {item.title}
      </h3>
      <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Task</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-200">{item.task}</p>
        {item.notes.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-400">
            {item.notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={submit} className="space-y-3">
        <ChoiceList
          options={item.options}
          name={`prompt-${item.id}`}
          selected={selected}
          onSelect={setSelected}
          result={result ? { answerId: result.answerId, chosenId: selected, correct: result.correct } : null}
          disabled={result !== null}
        />
        {result === null ? (
          <button type="submit" disabled={!selected} className={`${primaryBtn} w-full`}>
            Check prompt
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
            <p className="font-semibold">{result.correct ? 'Correct choice.' : 'Not the best choice.'}</p>
            {!result.correct && (
              <p className="text-slate-200">
                <span className="font-semibold">Best prompt:</span> {result.answerText}
              </p>
            )}
            <p className="text-slate-200">
              <span className="font-semibold">Takeaway:</span> {item.takeaway}
            </p>
            <p className="text-xs text-slate-400">Each option above shows why it is strong or weak.</p>
            <button type="button" onClick={reset} className={smallBtn}>
              Try again
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
