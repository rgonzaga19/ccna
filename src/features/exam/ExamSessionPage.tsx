import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import InlineText from '../../components/InlineText';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { builtinQuestions } from '../../lib/questions';
import {
  isCorrectResponse,
  multiSelectionCount,
  shuffleQuestionOptions,
  type QuestionResponse,
} from '../../lib/practiceGrading';
import { usePracticeProgress } from '../../lib/practiceProgress';
import {
  buildExamQuestions,
  examDurationMinutes,
  examLengthLabel,
  examQuestionCount,
  formatCountdown,
  isAnswered,
  performanceTasksFor,
  recentQuestionIds,
  type ExamLength,
  type MockAttemptMeta,
  type PerformanceTaskStub,
} from '../../lib/mockExam';
import { recentMockAttempts, saveMockAttempt } from '../../lib/mockExamHistory';
import type { Question } from '../../lib/schemas';

const LENGTHS: ExamLength[] = ['full', 'half', 'sprint'];

const smallBtn =
  'rounded-md border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 disabled:cursor-not-allowed disabled:opacity-40';

interface ExamInit {
  sessionId: string;
  startedAt: number;
  durationMs: number;
  length: ExamLength;
  targetScore: number;
  questions: Question[];
  perfTasks: PerformanceTaskStub[];
}

function questionInstruction(q: Question): string {
  switch (q.type) {
    case 'multi': {
      const count = multiSelectionCount(q);
      return `Choose ${count} answers.`;
    }
    case 'dragdrop':
      return 'Put the items in the correct order.';
    case 'fillblank':
      return q.tags.includes('command')
        ? 'Type the command. Case does not matter. Standard IOS abbreviations are accepted.'
        : 'Type your answer.';
    default:
      return 'Choose one answer.';
  }
}

export default function ExamSessionPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const raw = searchParams.get('length') ?? 'full';
  const length: ExamLength = (LENGTHS as string[]).includes(raw) ? (raw as ExamLength) : 'full';
  return <ExamRunner key={location.key} length={length} />;
}

function ExamRunner({ length }: { length: ExamLength }) {
  const navigate = useNavigate();
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const fullLength = useSettings((s) => s.mockFullLength);
  const targetScore = useSettings((s) => s.mockTargetScore);
  const recordAnswer = usePracticeProgress((s) => s.recordAnswer);

  const [init, setInit] = useState<ExamInit | null>(null);
  const [responses, setResponses] = useState<Record<string, QuestionResponse | null>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [performanceDone, setPerformanceDone] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'exam' | 'review' | 'confirm'>('exam');
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let recent = new Set<string>();
      try {
        recent = recentQuestionIds(await recentMockAttempts(2));
      } catch {
        recent = new Set<string>();
      }
      if (cancelled) return;
      const bp = getBlueprint(blueprintVersion);
      const total = examQuestionCount(length, fullLength);
      const picked = buildExamQuestions({ blueprint: bp, total, pool: builtinQuestions, recentIds: recent });
      const sessionId = `mock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const questions = picked.map((q) => shuffleQuestionOptions(q, sessionId));
      setInit({
        sessionId,
        startedAt: Date.now(),
        durationMs: examDurationMinutes(length) * 60 * 1000,
        length,
        targetScore,
        questions,
        perfTasks: performanceTasksFor(length),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [length, fullLength, targetScore, blueprintVersion]);

  // Warn before a page close or reload while the exam is running.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const submitExam = async (byTimeout: boolean) => {
    if (!init || submittingRef.current) return;
    submittingRef.current = true;
    const now = Date.now();
    const responsesOut: Record<string, QuestionResponse | null> = {};
    const saves: Promise<void>[] = [];
    let attempted = 0;
    let correctCount = 0;
    for (const q of init.questions) {
      const response = responses[q.id] ?? null;
      responsesOut[q.id] = response;
      if (isAnswered(response)) {
        attempted += 1;
        const ok = isCorrectResponse(q, response as QuestionResponse);
        if (ok) correctCount += 1;
        saves.push(recordAnswer(q.id, q.topicId, ok).catch(() => undefined));
      }
    }
    const meta: MockAttemptMeta = {
      length: init.length,
      targetScore: init.targetScore,
      questionIds: init.questions.map((q) => q.id),
      responses: responsesOut,
      flagged,
      performanceTaskIds: init.perfTasks.map((t) => t.id),
      performanceDone,
      submittedByTimeout: byTimeout,
    };
    try {
      await saveMockAttempt({
        id: init.sessionId,
        blueprintVersion,
        startedAt: new Date(init.startedAt).toISOString(),
        endedAt: new Date(now).toISOString(),
        durationMs: Math.min(now - init.startedAt, init.durationMs),
        itemsAttempted: attempted,
        itemsCorrect: correctCount,
        meta,
      });
      await Promise.all(saves);
      navigate(`/exam/results/${encodeURIComponent(init.sessionId)}`, { replace: true });
    } catch {
      submittingRef.current = false;
      setSaveError(true);
    }
  };

  // Countdown. Auto-submit when it reaches zero.
  useEffect(() => {
    if (!init) return;
    const tick = () => {
      const left = Math.max(0, init.startedAt + init.durationMs - Date.now());
      setRemainingMs(left);
      if (left <= 0) void submitExam(true);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
    // submitExam closes over current responses; the ref guard stops double submits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [init]);

  const items = useMemo(() => {
    if (!init) return [];
    const questionItems = init.questions.map((q) => ({ kind: 'question' as const, id: q.id, question: q }));
    const perfItems = init.perfTasks.map((t) => ({ kind: 'performance' as const, id: t.id, task: t }));
    return [...questionItems, ...perfItems];
  }, [init]);

  const totalItems = items.length;
  const current = items[index];

  if (!init) {
    return <p className="p-4 text-sm text-slate-400">Loading your mock exam...</p>;
  }
  if (saveError) {
    return (
      <div className="space-y-3 p-4">
        <p role="alert" className="rounded-md border border-rose-500/50 bg-rose-500/10 p-3 text-sm text-rose-200">
          The exam result could not be saved on this device. Check the browser storage and try again.
        </p>
        <button type="button" onClick={() => void submitExam(false)} className={smallBtn}>
          Try to submit again
        </button>
      </div>
    );
  }

  const questionItems = items.filter((item) => item.kind === 'question');
  const questionIndexById = new Map(questionItems.map((item, i) => [item.id, i]));
  const unansweredIds = questionItems
    .filter((item) => !isAnswered(responses[item.id] ?? null))
    .map((item) => item.id);
  const flaggedCount = flagged.length;
  const isFlagged = (id: string) => flagged.includes(id);
  const toggleFlag = (id: string) => {
    setFlagged((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const setResponse = (id: string, value: QuestionResponse | null) => {
    setResponses((prev) => ({ ...prev, [id]: value }));
  };

  const toggleMulti = (q: Question, optionId: string) => {
    const required = multiSelectionCount(q);
    const prev = Array.isArray(responses[q.id]) ? (responses[q.id] as string[]) : [];
    if (prev.includes(optionId)) {
      setResponse(q.id, prev.filter((id) => id !== optionId));
    } else if (prev.length < required) {
      setResponse(q.id, [...prev, optionId]);
    }
  };

  const moveOrder = (q: Question, from: number, to: number) => {
    const currentOrder = Array.isArray(responses[q.id])
      ? (responses[q.id] as string[])
      : q.options.map((o) => o.id);
    if (to < 0 || to >= currentOrder.length || from === to) return;
    const next = [...currentOrder];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setResponse(q.id, next);
  };

  const goToItem = (i: number) => {
    setIndex(Math.max(0, Math.min(totalItems - 1, i)));
    setPhase('exam');
    window.scrollTo({ top: 0 });
  };

  const remainingForDisplay = remainingMs ?? init.durationMs;
  const timeLow = remainingForDisplay <= 5 * 60 * 1000;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-2">
      <div className="text-xs text-slate-300">
        <span className="font-semibold text-slate-100">Mock exam</span> · {examLengthLabel(length)} ·{' '}
        {phase === 'exam' ? (
          <span>
            Item {index + 1} of {totalItems}
          </span>
        ) : (
          <span>Review</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span
          className={`font-mono text-sm font-bold tabular-nums ${timeLow ? 'text-rose-300' : 'text-slate-100'}`}
          aria-label={`Time remaining ${formatCountdown(remainingForDisplay)}`}
        >
          {formatCountdown(remainingForDisplay)}
        </span>
        <button type="button" onClick={() => setQuitOpen(true)} className={smallBtn}>
          Quit
        </button>
      </div>
    </div>
  );

  if (phase === 'review' || phase === 'confirm') {
    const itemLabel = (item: (typeof items)[number], i: number) =>
      item.kind === 'question' ? String((questionIndexById.get(item.id) ?? i) + 1) : `P${i - questionItems.length + 1}`;
    return (
      <div className="space-y-3">
        {header}
        {phase === 'confirm' ? (
          <section className="space-y-3 rounded-md border border-amber-500/50 bg-amber-500/10 p-4" aria-labelledby="confirm-heading">
            <h2 id="confirm-heading" className="text-base font-semibold text-amber-100">
              Submit your exam?
            </h2>
            <p className="text-sm text-amber-100/90">
              Unanswered questions: {unansweredIds.length}. Flagged items: {flaggedCount}. You cannot change your
              answers after you submit.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void submitExam(false)}
                className="rounded-md bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300"
              >
                Yes, submit exam
              </button>
              <button type="button" onClick={() => setPhase('review')} className={smallBtn}>
                Go back to review
              </button>
            </div>
          </section>
        ) : (
          <section className="space-y-3 rounded-md border border-slate-700 bg-slate-900 p-4" aria-labelledby="review-heading">
            <h2 id="review-heading" className="text-base font-semibold text-slate-100">
              Review your answers
            </h2>
            <p className="text-xs text-slate-400">
              Select a number to go back to that item. Answered items are filled. Flagged items have an amber border.
            </p>
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10" aria-label="Exam item list">
              {items.map((item, i) => {
                const answered = item.kind === 'question' && isAnswered(responses[item.id] ?? null);
                const flag = isFlagged(item.id);
                const done = item.kind === 'performance' && performanceDone[item.id];
                const cls = answered || done
                  ? 'border-slate-300 bg-slate-200 text-slate-950'
                  : 'border-slate-600 bg-slate-950 text-slate-300';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToItem(i)}
                    aria-label={`${item.kind === 'question' ? 'Question' : 'Performance task'} ${itemLabel(item, i)}${
                      answered ? ', answered' : done ? ', marked done' : ', not answered'
                    }${flag ? ', flagged' : ''}`}
                    className={`relative rounded-md border px-1 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-sky-300 ${cls} ${
                      flag ? 'ring-2 ring-amber-400' : ''
                    }`}
                  >
                    {itemLabel(item, i)}
                    {flag && <span className="absolute -right-1 -top-1 text-[10px] text-amber-300">⚑</span>}
                  </button>
                );
              })}
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <p>
                <span className="font-semibold">Unanswered ({unansweredIds.length}):</span>{' '}
                {unansweredIds.length === 0
                  ? 'none'
                  : unansweredIds.map((id) => (questionIndexById.get(id) ?? 0) + 1).join(', ')}
              </p>
              <p>
                <span className="font-semibold">Flagged ({flaggedCount}):</span>{' '}
                {flaggedCount === 0
                  ? 'none'
                  : items
                      .map((item, i) => ({ item, i }))
                      .filter(({ item }) => isFlagged(item.id))
                      .map(({ item, i }) => itemLabel(item, i))
                      .join(', ')}
              </p>
              <p>
                Performance-based tasks marked done: {init.perfTasks.filter((t) => performanceDone[t.id]).length} of{' '}
                {init.perfTasks.length} (not graded in this build).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setPhase('exam');
                  window.scrollTo({ top: 0 });
                }}
                className={smallBtn}
              >
                Back to questions
              </button>
              <button
                type="button"
                onClick={() => setPhase('confirm')}
                className="rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                Submit exam
              </button>
            </div>
          </section>
        )}
        {quitOpen && (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="quit-heading">
            <div className="w-full max-w-sm space-y-3 rounded-md border border-slate-700 bg-slate-900 p-4">
              <h2 id="quit-heading" className="text-base font-semibold text-slate-100">
                Quit this exam?
              </h2>
              <p className="text-sm text-slate-300">Your answers will be lost and the attempt will not be saved.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/exam')}
                  className="rounded-md bg-rose-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-rose-400"
                >
                  Quit and discard
                </button>
                <button type="button" onClick={() => setQuitOpen(false)} className={smallBtn}>
                  Keep going
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!current) {
    return (
      <div className="space-y-3">
        {header}
        <p className="rounded-md border border-slate-700 bg-slate-900 p-3 text-sm text-slate-400">
          No questions are loaded for this exam. The question bank is empty.
        </p>
        <button type="button" onClick={() => navigate('/exam')} className={smallBtn}>
          Back to Mock exam
        </button>
      </div>
    );
  }

  const isLast = index >= totalItems - 1;

  return (
    <div className="space-y-3">
      {header}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-wide text-slate-400">
          {current.kind === 'question'
            ? `Question ${(questionIndexById.get(current.id) ?? 0) + 1} of ${questionItems.length}`
            : `Performance-based task ${index - questionItems.length + 1} of ${init.perfTasks.length}`}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={isFlagged(current.id)}
            onClick={() => toggleFlag(current.id)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
              isFlagged(current.id)
                ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-amber-400/60'
            }`}
          >
            ⚑ {isFlagged(current.id) ? 'Flagged for review' : 'Flag for review'}
          </button>
          <button type="button" onClick={() => setPhase('review')} className={smallBtn}>
            Review
          </button>
        </div>
      </div>

      <section className="rounded-md border border-slate-700 bg-slate-900 p-4" aria-label="Exam item">
        {current.kind === 'performance' ? (
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">
              Performance-based task · Not graded in this build
            </p>
            <h2 className="text-base font-semibold text-slate-100">{current.task.title}</h2>
            <p className="text-sm leading-relaxed text-slate-200">{current.task.prompt}</p>
            <p className="rounded-md border border-slate-700 bg-slate-950 p-2 text-xs text-slate-400">{current.task.note}</p>
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={performanceDone[current.id] === true}
                onChange={(e) => setPerformanceDone((prev) => ({ ...prev, [current.id]: e.target.checked }))}
                className="h-4 w-4 accent-sky-500"
              />
              I completed this task in my lab practice
            </label>
          </div>
        ) : (
          (() => {
            const q = current.question;
            const response = responses[q.id] ?? null;
            const required = multiSelectionCount(q);
            const order = Array.isArray(response) ? response : q.options.map((o) => o.id);
            const selectedIds = Array.isArray(response) ? response : typeof response === 'string' ? [response] : [];

            return (
              <div className="space-y-3">
                {q.exhibit && (
                  <div>
                    {q.exhibit.kind === 'image' ? (
                      <img
                        src={q.exhibit.content}
                        alt={q.exhibit.caption ?? 'Exhibit'}
                        className="w-full rounded-md border border-slate-700 bg-slate-950"
                      />
                    ) : (
                      <pre className="overflow-x-auto rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs leading-snug text-slate-200">
                        <code>{q.exhibit.content}</code>
                      </pre>
                    )}
                    {q.exhibit.caption && <p className="mt-1 text-xs text-slate-500">{q.exhibit.caption}</p>}
                  </div>
                )}
                <p className="text-xs text-slate-400">{questionInstruction(q)}</p>
                <h2 className="whitespace-pre-line text-sm font-medium leading-snug text-slate-100">
                  <InlineText text={q.stem} />
                </h2>

                {(q.type === 'single' || q.type === 'exhibit') && (
                  <div className="space-y-1.5">
                    {q.options.map((opt, i) => (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-sm ${
                          selectedIds.includes(opt.id)
                            ? 'border-sky-500 bg-sky-500/10 text-slate-100'
                            : 'border-slate-700 bg-slate-950/40 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`answer-${q.id}`}
                          checked={selectedIds.includes(opt.id)}
                          onChange={() => setResponse(q.id, opt.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
                        />
                        <span className="min-w-0">
                          <span className="mr-2 font-mono text-xs font-semibold opacity-70">
                            {String.fromCharCode(65 + i)}.
                          </span>
                          <InlineText text={opt.text} />
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'multi' && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-500">
                      Selected {selectedIds.length} of {required}.
                    </p>
                    {q.options.map((opt, i) => {
                      const picked = selectedIds.includes(opt.id);
                      const atLimit = selectedIds.length >= required && !picked;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-sm ${
                            picked
                              ? 'cursor-pointer border-sky-500 bg-sky-500/10 text-slate-100'
                              : atLimit
                                ? 'cursor-not-allowed border-slate-800 bg-slate-950/40 text-slate-500'
                                : 'cursor-pointer border-slate-700 bg-slate-950/40 text-slate-200 hover:border-slate-500'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={picked}
                            disabled={atLimit}
                            onChange={() => toggleMulti(q, opt.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
                          />
                          <span className="min-w-0">
                            <span className="mr-2 font-mono text-xs font-semibold opacity-70">
                              {String.fromCharCode(65 + i)}.
                            </span>
                            <InlineText text={opt.text} />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'dragdrop' && (
                  <ol className="space-y-1.5">
                    {order.map((id, i) => {
                      const text = q.options.find((o) => o.id === id)?.text ?? id;
                      return (
                        <li
                          key={id}
                          className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-950/40 px-2.5 py-1.5 text-sm text-slate-200"
                        >
                          <span className="shrink-0 font-mono text-xs text-slate-400">{i + 1}.</span>
                          <span className="min-w-0 flex-1">
                            <InlineText text={text} />
                          </span>
                          <span className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              aria-label={`Move item ${i + 1} up`}
                              disabled={i === 0}
                              onClick={() => moveOrder(q, i, i - 1)}
                              className={smallBtn}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label={`Move item ${i + 1} down`}
                              disabled={i === order.length - 1}
                              onClick={() => moveOrder(q, i, i + 1)}
                              className={smallBtn}
                            >
                              ↓
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {q.type === 'fillblank' && (
                  <div>
                    <label htmlFor="exam-fillblank" className="sr-only">
                      Your answer
                    </label>
                    <input
                      id="exam-fillblank"
                      type="text"
                      value={typeof response === 'string' ? response : ''}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      onChange={(e) => setResponse(q.id, e.target.value)}
                      placeholder="Type your answer"
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            );
          })()
        )}
      </section>

      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={index === 0} onClick={() => goToItem(index - 1)} className={smallBtn}>
          ← Previous
        </button>
        {isLast ? (
          <button
            type="button"
            onClick={() => setPhase('review')}
            className="rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            Review and submit
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goToItem(index + 1)}
            className="rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            Next →
          </button>
        )}
      </div>

      {quitOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="quit-heading">
          <div className="w-full max-w-sm space-y-3 rounded-md border border-slate-700 bg-slate-900 p-4">
            <h2 id="quit-heading" className="text-base font-semibold text-slate-100">
              Quit this exam?
            </h2>
            <p className="text-sm text-slate-300">Your answers will be lost and the attempt will not be saved.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/exam')}
                className="rounded-md bg-rose-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-rose-400"
              >
                Quit and discard
              </button>
              <button type="button" onClick={() => setQuitOpen(false)} className={smallBtn}>
                Keep going
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
