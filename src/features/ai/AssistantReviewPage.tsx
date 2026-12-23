import { useState, type FormEvent } from 'react';
import {
  REVIEW_DECISIONS,
  REVIEW_DECISION_LABELS,
  assistantReviews,
  gradeAssistantReview,
  type ReviewGrade,
} from '../../lib/aiContent';
import type { AssistantReviewItem, ReviewDecision } from '../../lib/aiSchemas';
import { BackLink, ChoiceList, PageHeader, PracticeNote, TopicBadge, primaryBtn, smallBtn } from './ui';

export default function AssistantReviewPage() {
  return (
    <div className="space-y-4">
      <BackLink to="/ai">AI practice</BackLink>
      <PageHeader
        eyebrow="Topic 5.1"
        title="Review AI assistant output"
        intro="Read the fault scenario and the AI assistant's diagnosis and fix. Decide to accept, modify, or reject it, and choose the best reason. The assistant is not always wrong: some outputs are correct."
      />
      <PracticeNote>
        Original exam practice, not vendor documentation. Judge each output on evidence, risk, and reversibility.
      </PracticeNote>
      {assistantReviews.map((item, i) => (
        <ReviewCard key={item.id} item={item} index={i} total={assistantReviews.length} />
      ))}
    </div>
  );
}

function ReviewCard({ item, index, total }: { item: AssistantReviewItem; index: number; total: number }) {
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [reasonId, setReasonId] = useState<string | null>(null);
  const [result, setResult] = useState<ReviewGrade | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!decision || !reasonId) return;
    setResult(gradeAssistantReview(item, decision, reasonId));
  }

  function reset() {
    setDecision(null);
    setReasonId(null);
    setResult(null);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby={`${item.id}-title`}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-sky-300">
          Case {index + 1} of {total}
        </span>
        <TopicBadge topicId={item.topicId} />
      </div>
      <h3 id={`${item.id}-title`} className="text-base font-semibold text-slate-50">
        {item.title}
      </h3>
      <p className="text-sm leading-relaxed text-slate-200">{item.scenario}</p>

      <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-300">AI assistant output</p>
        <pre className="mt-1.5 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">
          {item.assistantOutput}
        </pre>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <fieldset className="space-y-2" disabled={result !== null}>
          <legend className="text-sm font-semibold text-slate-100">1. Your decision</legend>
          {REVIEW_DECISIONS.map((d) => {
            const checked = decision === d.id;
            return (
              <label
                key={d.id}
                className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${
                  checked
                    ? 'border-sky-500 bg-sky-500/10 text-slate-100'
                    : 'border-slate-700 bg-slate-950/40 text-slate-200 hover:border-slate-500'
                }`}
              >
                <input
                  type="radio"
                  name={`decision-${item.id}`}
                  value={d.id}
                  checked={checked}
                  onChange={() => setDecision(d.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
                />
                <span>
                  <span className="block font-semibold">{d.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-400">{d.hint}</span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-100">2. Your reason</p>
          <ChoiceList
            options={item.reasons}
            name={`reason-${item.id}`}
            selected={reasonId}
            onSelect={setReasonId}
            result={
              result
                ? { answerId: item.answerReasonId, chosenId: reasonId, correct: result.reasonCorrect }
                : null
            }
            disabled={result !== null}
          />
        </div>

        {result === null ? (
          <button type="submit" disabled={!decision || !reasonId} className={`${primaryBtn} w-full`}>
            Check review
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
            <p className="font-semibold">
              {result.correct
                ? 'Correct. Your decision and reason match.'
                : 'Not quite. Check the decision and the reason below.'}
            </p>
            <div className="space-y-1 text-slate-200">
              <p className="font-semibold">
                Decision: {result.chosenDecision ? REVIEW_DECISION_LABELS[result.chosenDecision] : 'none'}{' '}
                {result.decisionCorrect ? '(correct)' : '(not correct)'}
              </p>
              {!result.decisionCorrect && (
                <p className="text-rose-100/90">{result.chosenDecisionExplanation}</p>
              )}
              {!result.decisionCorrect && (
                <p>
                  <span className="font-semibold">Correct decision: {REVIEW_DECISION_LABELS[result.answerDecision]}.</span>{' '}
                  {result.answerDecisionExplanation}
                </p>
              )}
              {result.decisionCorrect && <p className="text-emerald-100/90">{result.answerDecisionExplanation}</p>}
              <p className="pt-1 font-semibold">
                Reason: {result.reasonCorrect ? 'correct' : 'not correct'}
              </p>
              {!result.reasonCorrect && result.answerReason && (
                <p>
                  <span className="font-semibold">Best reason:</span> {result.answerReason.text}
                </p>
              )}
            </div>
            <p className="text-slate-200">
              <span className="font-semibold">Key idea:</span> {result.explanation}
            </p>
            <button type="button" onClick={reset} className={smallBtn}>
              Try again
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
