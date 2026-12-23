import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import InlineText from '../../components/InlineText';
import { getBlueprint } from '../../lib/blueprints';
import { builtinQuestions, questionTopicTitle, questionTypeLabel } from '../../lib/questions';
import {
  answerText,
  shuffleQuestionOptions,
  wrongOptionNotes,
  type QuestionResponse,
} from '../../lib/practiceGrading';
import { examLengthLabel, formatCountdown, gradeMockAttempt } from '../../lib/mockExam';
import { getMockAttempt, readMockMeta } from '../../lib/mockExamHistory';
import type { Question, StudySession } from '../../lib/schemas';
import type { ReviewItem } from '../../lib/mockExam';

const BANK_TOPICS = new Set(builtinQuestions.map((q) => q.topicId));

function responseList(response: QuestionResponse | null): string[] {
  if (Array.isArray(response)) return response;
  if (typeof response === 'string') return [response];
  return [];
}

function ReviewCard({ item, sessionId, number }: { item: ReviewItem; sessionId: string; number: number }) {
  const q: Question = shuffleQuestionOptions(item.question, sessionId);
  const selected = responseList(item.response);
  const notes = wrongOptionNotes(q);
  const options = q.options;
  const badge = !item.answered
    ? { text: 'Not answered', cls: 'border-slate-600 bg-slate-800 text-slate-300' }
    : item.correct
      ? { text: 'Correct', cls: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200' }
      : { text: 'Incorrect', cls: 'border-rose-500/50 bg-rose-500/10 text-rose-200' };

  return (
    <article
      id={`review-${number}`}
      className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
      aria-label={`Question ${number}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>
          Q{number} · Topic {q.topicId} {questionTopicTitle(getBlueprint('v2.0'), q.topicId)} ·{' '}
          {questionTypeLabel(q.type)}
        </span>
        <span className="flex items-center gap-1.5">
          {item.flagged && <span className="text-amber-300">⚑ Flagged</span>}
          <span className={`rounded-full border px-2 py-0.5 font-semibold ${badge.cls}`}>{badge.text}</span>
        </span>
      </div>

      {q.exhibit && (
        <div>
          {q.exhibit.kind === 'image' ? (
            <img
              src={q.exhibit.content}
              alt={q.exhibit.caption ?? 'Exhibit'}
              className="w-full rounded-lg border border-slate-800 bg-slate-950"
            />
          ) : (
            <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
              <code>{q.exhibit.content}</code>
            </pre>
          )}
          {q.exhibit.caption && <p className="mt-1 text-xs text-slate-500">{q.exhibit.caption}</p>}
        </div>
      )}

      <p className="whitespace-pre-line text-sm font-medium leading-relaxed text-slate-100">
        <InlineText text={q.stem} />
      </p>

      {(q.type === 'single' || q.type === 'exhibit' || q.type === 'multi') && (
        <ul className="space-y-1.5">
          {options.map((opt, i) => {
            const isAnswer = opt.id === q.answer || (Array.isArray(q.answer) && q.answer.includes(opt.id));
            const isPicked = selected.includes(opt.id);
            const cls = isAnswer
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-100'
              : isPicked
                ? 'border-rose-500/50 bg-rose-500/10 text-rose-100'
                : 'border-slate-800 bg-slate-950/40 text-slate-400';
            return (
              <li key={opt.id} className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>
                <span className="mr-2 font-mono text-xs font-semibold opacity-70">
                  {String.fromCharCode(65 + i)}.
                </span>
                <InlineText text={opt.text} />
                {isAnswer && <span className="ml-2 text-[11px] font-semibold text-emerald-300">✓ correct</span>}
                {isPicked && !isAnswer && <span className="ml-2 text-[11px] font-semibold text-rose-300">your answer</span>}
                {isPicked && isAnswer && <span className="ml-2 text-[11px] font-semibold text-emerald-300">your answer</span>}
              </li>
            );
          })}
        </ul>
      )}

      {q.type === 'fillblank' && (
        <p className="text-sm text-slate-200">
          <span className="font-semibold">Your answer:</span>{' '}
          {typeof item.response === 'string' && item.response.trim() !== '' ? (
            <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs">{item.response}</code>
          ) : (
            <span className="text-slate-500">none</span>
          )}
        </p>
      )}

      {q.type === 'dragdrop' && (
        <p className="text-sm text-slate-200">
          <span className="font-semibold">Your order:</span>{' '}
          {selected.length > 0
            ? selected.map((id) => options.find((o) => o.id === id)?.text ?? id).join(' → ')
            : 'none'}
        </p>
      )}

      <p className="text-sm text-slate-100">
        <span className="font-semibold">Correct answer:</span> <InlineText text={answerText(q)} />
      </p>
      <p className="text-sm leading-relaxed text-slate-200">
        <span className="font-semibold text-slate-100">Why: </span>
        <InlineText text={q.explanation} />
      </p>
      {notes.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Why each wrong option is wrong</p>
          <ul className="mt-1 space-y-1 text-sm text-slate-300">
            {notes.map((note) => (
              <li key={note.id}>
                <span className="font-medium text-slate-100">
                  <InlineText text={note.text} />
                </span>
                {' — '}
                <InlineText text={note.why} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

export default function ExamResultsPage() {
  const { sessionId = '' } = useParams();
  const [status, setStatus] = useState<'loading' | 'missing' | 'ready'>('loading');
  const [session, setSession] = useState<StudySession | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMockAttempt(decodeURIComponent(sessionId))
      .then((row) => {
        if (cancelled) return;
        if (row && readMockMeta(row)) {
          setSession(row);
          setStatus('ready');
        } else {
          setStatus('missing');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('missing');
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const meta = session ? readMockMeta(session) : null;
  const bp = getBlueprint(session?.blueprintVersion ?? 'v2.0');
  const result = useMemo(
    () => (session && meta ? gradeMockAttempt(meta, session.durationMs ?? 0, builtinQuestions, bp) : null),
    [session, meta, bp],
  );

  if (status === 'loading') {
    return (
      <div className="space-y-3">
        <Link to="/exam" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Mock exam
        </Link>
        <p className="text-sm text-slate-400">Loading your result...</p>
      </div>
    );
  }

  if (status === 'missing' || !session || !meta || !result) {
    return (
      <div className="space-y-3">
        <Link to="/exam" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Mock exam
        </Link>
        <h2 className="text-xl font-bold text-slate-50">Result not found</h2>
        <p className="text-sm text-slate-400">This mock exam attempt is not saved on this device.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Link to="/exam" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Mock exam
        </Link>
        <h2 className="mt-2 text-xl font-bold text-slate-50">
          Mock exam result · {examLengthLabel(meta.length)}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {new Date(session.startedAt).toLocaleString()} · blueprint {session.blueprintVersion}
          {meta.submittedByTimeout ? ' · submitted when time ran out' : ''}
        </p>
      </div>

      <section className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5" aria-labelledby="readiness-heading">
        <p id="readiness-heading" className="text-xs font-semibold uppercase tracking-wide text-sky-300">
          Readiness estimate
        </p>
        <p className="mt-1 text-4xl font-bold text-slate-50">{result.readiness}%</p>
        <p className="mt-1 text-sm text-slate-200">
          {result.correct} correct of {result.scoredTotal} scored questions · {result.unanswered} unanswered
        </p>
        <p className={`mt-2 text-sm font-semibold ${result.meetsTarget ? 'text-emerald-300' : 'text-amber-200'}`}>
          {result.meetsTarget
            ? `At or above your target (${result.targetScore}%) by ${result.pointsVsTarget} points.`
            : `Below your target (${result.targetScore}%) by ${Math.abs(result.pointsVsTarget)} points.`}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          This is a readiness estimate for study only, not an official score. Cisco does not publish a passing score.
          Unanswered questions count as incorrect.
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-lg bg-slate-950/40 p-2">
            <dt className="text-slate-400">Time used</dt>
            <dd className="mt-0.5 font-semibold text-slate-100">{formatCountdown(result.durationMs)}</dd>
          </div>
          <div className="rounded-lg bg-slate-950/40 p-2">
            <dt className="text-slate-400">Time per answered question</dt>
            <dd className="mt-0.5 font-semibold text-slate-100">
              {result.secondsPerQuestion === null ? '—' : `${result.secondsPerQuestion} s`}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-950/40 p-2">
            <dt className="text-slate-400">Performance-based tasks</dt>
            <dd className="mt-0.5 font-semibold text-slate-100">
              {result.performanceDone} of {result.performanceTotal} marked done
            </dd>
            <dd className="text-[11px] text-slate-500">Not graded in this build</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="domain-heading">
        <h3 id="domain-heading" className="text-sm font-semibold text-slate-100">
          Domain breakdown vs weight
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400">
              <tr>
                <th scope="col" className="py-1 pr-2 font-semibold">Domain</th>
                <th scope="col" className="py-1 pr-2 font-semibold">Weight</th>
                <th scope="col" className="py-1 pr-2 font-semibold">Qs</th>
                <th scope="col" className="py-1 pr-2 font-semibold">Correct</th>
                <th scope="col" className="py-1 pr-2 font-semibold">Score</th>
                <th scope="col" className="py-1 font-semibold">vs weight</th>
              </tr>
            </thead>
            <tbody>
              {result.domains.map((d) => (
                <tr key={d.domainId} className="border-t border-slate-800">
                  <td className="py-1.5 pr-2 text-slate-200">
                    {d.domainId}.0 {d.name}
                  </td>
                  <td className="py-1.5 pr-2 text-slate-300">{d.weight}%</td>
                  <td className="py-1.5 pr-2 text-slate-300">{d.questions}</td>
                  <td className="py-1.5 pr-2 text-slate-300">
                    {d.questions > 0 ? `${d.correct} / ${d.questions}` : '—'}
                  </td>
                  <td className="py-1.5 pr-2 font-semibold text-slate-100">
                    {d.percent === null ? '—' : `${d.percent}%`}
                  </td>
                  <td
                    className={`py-1.5 font-semibold ${
                      d.diff === null
                        ? 'text-slate-500'
                        : d.diff > 0
                          ? 'text-emerald-300'
                          : d.diff < 0
                            ? 'text-rose-300'
                            : 'text-slate-300'
                    }`}
                  >
                    {d.diff === null ? 'no questions' : `${d.diff > 0 ? '+' : ''}${d.diff} pts`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500">
          The current bank has Domains 1 and 2 only. Domains with no questions in the bank show "no questions".
        </p>
      </section>

      <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="flagged-heading">
        <h3 id="flagged-heading" className="text-sm font-semibold text-slate-100">
          Flagged vs correct
        </h3>
        <ul className="space-y-1 text-sm text-slate-300">
          <li>
            Flagged: <span className="font-semibold text-slate-100">{result.flaggedCount}</span> · correct{' '}
            <span className="font-semibold text-slate-100">{result.flaggedCorrect}</span>
          </li>
          <li>
            Not flagged and answered: <span className="font-semibold text-slate-100">{result.unflaggedAnswered}</span> ·
            correct <span className="font-semibold text-slate-100">{result.unflaggedCorrect}</span>
          </li>
        </ul>
      </section>

      <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="fix-heading">
        <h3 id="fix-heading" className="text-sm font-semibold text-slate-100">
          Fix these first
        </h3>
        <ol className="space-y-2">
          {result.fixFirst.slice(0, 5).map((row, i) => (
            <li key={row.topicId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
              <span className="min-w-0 text-sm text-slate-200">
                <span className="mr-2 font-mono text-xs text-slate-500">#{i + 1}</span>
                <span className="mr-2 font-mono text-xs text-slate-500">{row.topicId}</span>
                {row.title}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-xs text-slate-400">
                  {row.correct}/{row.questions} · {Math.round(row.accuracy * 100)}%
                </span>
                {BANK_TOPICS.has(row.topicId) && (
                  <Link
                    to={`/practice/session?mode=topic&topic=${encodeURIComponent(row.topicId)}`}
                    className="rounded-lg border border-slate-700 px-2 py-1 text-xs font-semibold text-sky-300 hover:border-sky-500/60"
                  >
                    Drill
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3" aria-labelledby="answer-review-heading">
        <h3 id="answer-review-heading" className="text-base font-semibold text-slate-50">
          Full answer review
        </h3>
        {result.review.map((item, i) => (
          <ReviewCard key={item.question.id} item={item} sessionId={session.id} number={i + 1} />
        ))}
      </section>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          to="/exam"
          className="block rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400"
        >
          Back to Mock exam
        </Link>
        <Link
          to="/"
          className="block rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-center text-sm font-semibold text-slate-100 hover:border-sky-500/60"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
