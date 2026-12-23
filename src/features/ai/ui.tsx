import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export const smallBtn =
  'rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
export const primaryBtn =
  'rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-40';

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-block text-xs font-semibold text-sky-400 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
    >
      ← {children}
    </Link>
  );
}

export function PageHeader({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: ReactNode }) {
  return (
    <div className="space-y-1">
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-sky-400">{eyebrow}</p>}
      <h2 className="text-xl font-bold text-slate-50">{title}</h2>
      {intro && <p className="text-sm leading-relaxed text-slate-400">{intro}</p>}
    </div>
  );
}

export function PracticeNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="note"
      className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-xs leading-relaxed text-sky-100"
    >
      {children}
    </p>
  );
}

export function TopicBadge({ topicId }: { topicId: string }) {
  return (
    <span className="rounded-full border border-slate-700 bg-slate-950/60 px-2 py-0.5 font-semibold text-slate-300">
      Topic {topicId}
    </span>
  );
}

export interface ChoiceOption {
  id: string;
  text: string;
  explanation?: string;
}

export interface ChoiceResult {
  /** Correct option id. Use null for ungraded selections. */
  answerId: string | null;
  chosenId: string | null;
  /** true or false after grading. Use null for ungraded selections. */
  correct: boolean | null;
}

export function ChoiceList({
  options,
  name,
  selected,
  onSelect,
  result = null,
  disabled = false,
  mono = false,
}: {
  options: ChoiceOption[];
  name: string;
  selected: string | null;
  onSelect: (id: string) => void;
  result?: ChoiceResult | null;
  disabled?: boolean;
  mono?: boolean;
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">Choose one option</legend>
      {options.map((opt) => {
        const checked = selected === opt.id;
        const graded = result !== null && result.answerId !== null;
        const isAnswer = graded && opt.id === result.answerId;
        const isWrongPick = graded && checked && opt.id !== result.answerId;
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
              name={name}
              value={opt.id}
              checked={checked}
              onChange={() => onSelect(opt.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
            />
            <span className="min-w-0 flex-1">
              <span className={mono ? 'block whitespace-pre-wrap break-words font-mono text-xs leading-relaxed' : 'block'}>
                {opt.text}
              </span>
              {graded && opt.explanation && (
                <span
                  className={`mt-1.5 block rounded-lg border p-2 text-xs leading-relaxed ${
                    isAnswer
                      ? 'border-emerald-500/40 bg-emerald-500/5 text-emerald-100/90'
                      : isWrongPick
                        ? 'border-rose-500/40 bg-rose-500/5 text-rose-100/90'
                        : 'border-slate-700 bg-slate-950/40 text-slate-400'
                  }`}
                >
                  {opt.explanation}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
