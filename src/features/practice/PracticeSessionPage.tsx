import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import InlineText from '../../components/InlineText';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { lessonForTopic } from '../../lib/lessons';
import { questionTopicTitle, questionTypeLabel } from '../../lib/questions';
import {
  CONFIDENCE_OPTIONS,
  answerText,
  correctOptionIds,
  isCorrectResponse,
  multiSelectionCount,
  shuffleQuestionOptions,
  wrongOptionNotes,
  type QuestionResponse,
} from '../../lib/practiceGrading';
import { buildPracticeSet, localDateKey, type PracticeMode, type PracticeSet } from '../../lib/practiceEngine';
import { usePracticeProgress } from '../../lib/practiceProgress';
import { WHY_MISSED_LABELS } from '../../lib/analytics';
import type { Confidence, Question, WhyMissed } from '../../lib/schemas';

interface AnswerLog {
  questionId: string;
  topicId: string;
  correct: boolean;
  confidence: Confidence;
}

const MODES: PracticeMode[] = ['topic', 'domain', 'weak', 'mistakes', 'quick5'];

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const secondaryBtn =
  'rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 disabled:cursor-not-allowed disabled:opacity-40';

export default function PracticeSessionPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const rawMode = searchParams.get('mode') ?? 'quick5';
  const mode: PracticeMode = (MODES as string[]).includes(rawMode) ? (rawMode as PracticeMode) : 'quick5';
  const topicId = searchParams.get('topic') ?? '';
  const domainId = searchParams.get('domain') ?? '';
  // Every navigation starts a fresh session, even when the route stays the same.
  return <SessionRunner key={location.key} mode={mode} topicId={topicId} domainId={domainId} />;
}

function SessionRunner({ mode, topicId, domainId }: { mode: PracticeMode; topicId: string; domainId: string }) {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const bp = getBlueprint('v2.0');
  const entries = usePracticeProgress((s) => s.entries);
  const loaded = usePracticeProgress((s) => s.loaded);
  const load = usePracticeProgress((s) => s.load);
  const recordAnswer = usePracticeProgress((s) => s.recordAnswer);
  const saveSession = usePracticeProgress((s) => s.saveSession);
  const reportError = usePracticeProgress((s) => s.reportError);
  const setWhyMissed = usePracticeProgress((s) => s.setWhyMissed);

  const [setInfo, setSetInfo] = useState<PracticeSet | null>(null);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [confidence, setConfidence] = useState<Confidence>('unsure');
  const [revealed, setRevealed] = useState(false);
  const [correctNow, setCorrectNow] = useState<boolean | null>(null);
  const [log, setLog] = useState<AnswerLog[]>([]);
  const [finished, setFinished] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportDone, setReportDone] = useState(false);
  const [whySaved, setWhySaved] = useState<WhyMissed | null>(null);
  const [whyConfused, setWhyConfused] = useState(false);
  const [whyNote, setWhyNote] = useState('');
  const [showTimer, setShowTimer] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const startedAtRef = useRef(new Date());
  const savedRef = useRef(false);
  const dragFromRef = useRef<number | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (questions !== null || !loaded) return;
    const built = buildPracticeSet({
      mode,
      topicId: topicId || undefined,
      domainId: domainId || undefined,
      entries,
    });
    const sessionSeed = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setSetInfo(built);
    setQuestions(built.questions.map((q) => shuffleQuestionOptions(q, sessionSeed)));
    startedAtRef.current = new Date();
  }, [questions, loaded, mode, topicId, domainId, entries]);

  useEffect(() => {
    if (!showTimer || finished) return;
    const tick = () =>
      setElapsed(Math.floor((Date.now() - startedAtRef.current.getTime()) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [showTimer, finished]);

  const current = questions && index < questions.length ? questions[index] : undefined;

  useEffect(() => {
    const q = questions && index < questions.length ? questions[index] : undefined;
    setOrder(q && q.type === 'dragdrop' ? q.options.map((o) => o.id) : []);
  }, [index, questions]);

  const correctIds = useMemo(() => (current ? new Set(correctOptionIds(current)) : new Set<string>()), [current]);
  const wrongNotes = useMemo(() => (current ? wrongOptionNotes(current) : []), [current]);
  const optionText = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of current?.options ?? []) map.set(o.id, o.text);
    return map;
  }, [current]);

  const submitAnswer = (response: QuestionResponse) => {
    if (!current || revealed) return;
    const correct = isCorrectResponse(current, response);
    setRevealed(true);
    setCorrectNow(correct);
    setWhySaved(null);
    setWhyConfused(false);
    setWhyNote('');
    setLog((prev) => [...prev, { questionId: current.id, topicId: current.topicId, correct, confidence }]);
    void recordAnswer(current.id, current.topicId, correct, confidence);
  };

  const saveWhyMissed = async (why: WhyMissed, note?: string) => {
    if (!current) return;
    await setWhyMissed(current.id, current.topicId, why, note);
    setWhySaved(why);
    if (why === 'confusion') setWhyNote((note ?? '').trim());
  };

  const toggleMulti = (optionId: string) => {
    if (!current || revealed) return;
    const required = multiSelectionCount(current);
    setSelected((prev) => {
      if (prev.includes(optionId)) return prev.filter((id) => id !== optionId);
      if (prev.length >= required) return prev;
      return [...prev, optionId];
    });
  };

  const moveOrder = (from: number, to: number) => {
    if (revealed || to < 0 || to >= order.length || from === to) return;
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const saveReport = async () => {
    if (!current) return;
    await reportError(current.id, reportText);
    setReportOpen(false);
    setReportText('');
    setReportDone(true);
  };

  const next = async () => {
    if (!current) return;
    const isLast = questions !== null && index >= questions.length - 1;
    if (isLast) {
      if (!savedRef.current && questions) {
        savedRef.current = true;
        const now = new Date();
        try {
          await saveSession({
            mode,
            blueprintVersion,
            startedAt: startedAtRef.current.toISOString(),
            endedAt: now.toISOString(),
            durationMs: now.getTime() - startedAtRef.current.getTime(),
            questionIds: questions.map((q) => q.id),
            itemsAttempted: log.length,
            itemsCorrect: log.filter((l) => l.correct).length,
            meta: {
              date: localDateKey(now),
              luckyGuesses: log.filter((l) => l.correct && l.confidence === 'guessed').length,
              topicId: mode === 'topic' ? topicId : undefined,
              domainId: mode === 'domain' ? domainId : undefined,
            },
          });
        } catch {
          // A failed session save must not block the results screen.
        }
      }
      setFinished(true);
      window.scrollTo({ top: 0 });
      return;
    }
    setRevealed(false);
    setCorrectNow(null);
    setSelected([]);
    setTextAnswer('');
    setConfidence('unsure');
    setReportOpen(false);
    setReportText('');
    setReportDone(false);
    setWhySaved(null);
    setWhyConfused(false);
    setWhyNote('');
    setIndex((i) => i + 1);
    window.scrollTo({ top: 0 });
  };

  if (!loaded || questions === null) {
    return (
      <div className="space-y-4">
        <Link to="/practice" className="text-sm text-sky-400 hover:text-sky-300">
          ← Back to Practice
        </Link>
        <p className="text-sm text-slate-400">Loading questions...</p>
      </div>
    );
  }

  if (finished) {
    const total = log.length;
    const correctCount = log.filter((l) => l.correct).length;
    const wrongLog = log.filter((l) => !l.correct);
    const lucky = log.filter((l) => l.correct && l.confidence === 'guessed').length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const byId = new Map(questions.map((q) => [q.id, q]));
    const missedTopics = [...new Set(wrongLog.map((l) => l.topicId))];

    return (
      <div className="space-y-5">
        <Link to="/practice" className="inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Back to Practice
        </Link>
        <div>
          <h2 className="text-xl font-bold text-slate-50">{setInfo?.title} results</h2>
          {setInfo?.subtitle && <p className="mt-1 text-sm text-slate-400">{setInfo.subtitle}</p>}
        </div>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Score</p>
          <p className="mt-1 text-4xl font-bold text-slate-50">
            {correctCount}
            <span className="text-lg font-semibold text-slate-400"> / {total}</span>
          </p>
          <p className="mt-1 text-sm text-slate-300">{pct}% correct</p>
          <p className="mt-2 text-xs text-slate-500">
            Time: {formatClock(Math.round((Date.now() - startedAtRef.current.getTime()) / 1000))}
            {lucky > 0 ? ` · ${lucky} lucky guess${lucky === 1 ? '' : 'es'} (marked "Guessed")` : ''}
          </p>
        </section>

        {wrongLog.length > 0 ? (
          <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="missed-heading">
            <h3 id="missed-heading" className="text-sm font-semibold text-slate-100">
              Questions you missed
            </h3>
            <ul className="space-y-2">
              {wrongLog.map((entry) => {
                const q = byId.get(entry.questionId);
                if (!q) return null;
                const lesson = lessonForTopic(q.topicId);
                return (
                  <li key={entry.questionId} className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 text-sm">
                    <p className="text-[11px] text-slate-500">
                      {q.topicId} · {questionTopicTitle(bp, q.topicId)} · {questionTypeLabel(q.type)}
                    </p>
                    <p className="mt-1 text-slate-200">{q.stem.length > 140 ? `${q.stem.slice(0, 140)}...` : q.stem}</p>
                    {lesson ? (
                      <Link to={`/learn/lesson/${q.topicId}`} className="mt-1 inline-block text-xs text-sky-400 hover:text-sky-300">
                        Open lesson
                      </Link>
                    ) : (
                      <Link
                        to={`/learn/domain/${q.topicId.split('.')[0]}`}
                        className="mt-1 inline-block text-xs text-sky-400 hover:text-sky-300"
                      >
                        See Domain {q.topicId.split('.')[0]} topics
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            {missedTopics.length > 0 && (
              <p className="text-xs text-slate-400">
                Topics to review:{' '}
                {missedTopics.map((id, i) => (
                  <span key={id}>
                    {i > 0 ? ', ' : ''}
                    <Link to={`/practice/session?mode=topic&topic=${encodeURIComponent(id)}`} className="text-sky-400 underline hover:text-sky-300">
                      {id}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </section>
        ) : (
          <section className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100">
            All correct. Move on, or come back later for spaced review.
          </section>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <Link
            to="/practice"
            className="block rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            Back to Practice
          </Link>
          {wrongLog.length > 0 && mode !== 'mistakes' ? (
            <Link
              to="/practice/session?mode=mistakes"
              className="block rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-center text-sm font-semibold text-slate-100 hover:border-sky-500/60"
            >
              Start mistake review
            </Link>
          ) : (
            <Link
              to="/practice/session?mode=quick5"
              className="block rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-center text-sm font-semibold text-slate-100 hover:border-sky-500/60"
            >
              Try Quick 5
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!current) {
    const emptyMessage: Record<PracticeMode, string> = {
      topic: `No questions are loaded for topic ${topicId || 'unknown'} yet.`,
      domain: `No questions are loaded for domain ${domainId || 'unknown'} yet.`,
      weak: 'Answer some questions first. Weak-spots needs your accuracy by topic.',
      mistakes: 'No mistakes to review. Questions you miss appear here.',
      quick5: 'No questions are loaded yet.',
    };
    return (
      <div className="space-y-4">
        <Link to="/practice" className="inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Back to Practice
        </Link>
        <h2 className="text-xl font-bold text-slate-50">{setInfo?.title ?? 'Practice'}</h2>
        <p className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-400">
          {emptyMessage[mode]}
        </p>
      </div>
    );
  }

  const lesson = lessonForTopic(current.topicId);
  const required = multiSelectionCount(current);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/practice" className="text-sm text-sky-400 hover:text-sky-300">
          ← Quit drill
        </Link>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={showTimer}
            onChange={(e) => setShowTimer(e.target.checked)}
            className="h-4 w-4 accent-sky-500"
          />
          Show timer
          {showTimer && (
            <span className="font-mono text-slate-200" aria-live="off">
              {formatClock(elapsed)}
            </span>
          )}
        </label>
      </div>

      <div>
        <h2 className="text-lg font-bold text-slate-50">{setInfo?.title}</h2>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {setInfo?.subtitle} · Question {index + 1} of {questions.length}
          </span>
          <span>
            Score so far: {log.filter((l) => l.correct).length} / {log.length}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
          <div
            className="h-full rounded-full bg-sky-500 transition-all"
            style={{ width: `${((index + (revealed ? 1 : 0)) / questions.length) * 100}%` }}
          />
        </div>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5" aria-labelledby="question-heading">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Topic {current.topicId} · {questionTopicTitle(bp, current.topicId)}
          </span>
          <span>
            {questionTypeLabel(current.type)} · Difficulty {current.difficulty}/3
          </span>
        </div>

        {current.exhibit && (
          <div className="mt-3">
            {current.exhibit.kind === 'image' ? (
              <img
                src={current.exhibit.content}
                alt={current.exhibit.caption ?? 'Exhibit'}
                className="w-full rounded-lg border border-slate-800 bg-slate-950"
              />
            ) : (
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
                <code>{current.exhibit.content}</code>
              </pre>
            )}
            {current.exhibit.caption && (
              <p className="mt-1 text-xs text-slate-500">{current.exhibit.caption}</p>
            )}
          </div>
        )}

        <h3 id="question-heading" className="mt-3 whitespace-pre-line text-sm font-medium leading-relaxed text-slate-100">
          <InlineText text={current.stem} />
        </h3>

        <fieldset className="mt-4" disabled={revealed}>
          <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400">Confidence</legend>
          <div className="mt-1.5 flex gap-2">
            {CONFIDENCE_OPTIONS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={confidence === c.value}
                disabled={revealed}
                onClick={() => setConfidence(c.value)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-default ${
                  confidence === c.value
                    ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                    : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-sky-500/60'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Set this before you answer. "Guessed" correct answers are marked as lucky guesses.
          </p>
        </fieldset>

        {/* Single choice and exhibit */}
        {(current.type === 'single' || current.type === 'exhibit') && (
          <div className="mt-4 space-y-2">
            {current.options.map((opt, i) => {
              const isAnswer = correctIds.has(opt.id);
              const isPicked = selected.includes(opt.id);
              let cls = 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-sky-500/60';
              if (revealed) {
                if (isAnswer) cls = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100';
                else if (isPicked) cls = 'border-rose-500/60 bg-rose-500/10 text-rose-100';
                else cls = 'border-slate-800 bg-slate-900 text-slate-500';
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={revealed}
                  onClick={() => {
                    setSelected([opt.id]);
                    submitAnswer(opt.id);
                  }}
                  className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${cls}`}
                >
                  <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold uppercase opacity-70">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="min-w-0">
                    <InlineText text={opt.text} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Multiple choice */}
        {current.type === 'multi' && (
          <div className="mt-4 space-y-2">
            <p className="text-xs text-slate-400">
              Select exactly {required} option{required === 1 ? '' : 's'} ({selected.length}/{required} selected).
            </p>
            {current.options.map((opt, i) => {
              const isAnswer = correctIds.has(opt.id);
              const isPicked = selected.includes(opt.id);
              const atLimit = selected.length >= required && !isPicked;
              let cls = 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-sky-500/60';
              if (revealed) {
                if (isAnswer) cls = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100';
                else if (isPicked) cls = 'border-rose-500/60 bg-rose-500/10 text-rose-100';
                else cls = 'border-slate-800 bg-slate-900 text-slate-500';
              } else if (isPicked) {
                cls = 'border-sky-500 bg-sky-500/10 text-sky-100';
              } else if (atLimit) {
                cls = 'border-slate-800 bg-slate-900 text-slate-500';
              }
              return (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${cls} ${
                    revealed || atLimit ? 'cursor-default' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isPicked}
                    disabled={revealed || atLimit}
                    onChange={() => toggleMulti(opt.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500"
                  />
                  <span className="min-w-0">
                    <span className="mr-2 font-mono text-xs font-semibold uppercase opacity-70">
                      {String.fromCharCode(65 + i)}
                    </span>
                    <InlineText text={opt.text} />
                  </span>
                </label>
              );
            })}
            {!revealed && (
              <button
                type="button"
                disabled={selected.length !== required}
                onClick={() => submitAnswer(selected)}
                className="mt-1 w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Submit answer
              </button>
            )}
          </div>
        )}

        {/* Drag and drop ordering */}
        {current.type === 'dragdrop' && (
          <div className="mt-4 space-y-2">
            <p className="text-xs text-slate-400">
              Put the items in order. Use the arrow buttons, or drag an item with a mouse.
            </p>
            <ol className="space-y-2">
              {order.map((id, i) => {
                const positionOk = revealed && Array.isArray(current.answer) && current.answer[i] === id;
                let cls = 'border-slate-700 bg-slate-800/50 text-slate-200';
                if (revealed) {
                  cls = positionOk
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100'
                    : 'border-rose-500/60 bg-rose-500/10 text-rose-100';
                }
                return (
                  <li
                    key={id}
                    draggable={!revealed}
                    onDragStart={() => {
                      dragFromRef.current = i;
                    }}
                    onDragOver={(e) => {
                      if (!revealed) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragFromRef.current !== null) moveOrder(dragFromRef.current, i);
                      dragFromRef.current = null;
                    }}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${cls}`}
                  >
                    <span className="shrink-0 font-mono text-xs font-semibold text-slate-400">{i + 1}.</span>
                    <span className="min-w-0 flex-1">
                      <InlineText text={optionText.get(id) ?? id} />
                    </span>
                    {!revealed && (
                      <span className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          aria-label={`Move item ${i + 1} up`}
                          disabled={i === 0}
                          onClick={() => moveOrder(i, i - 1)}
                          className={secondaryBtn}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move item ${i + 1} down`}
                          disabled={i === order.length - 1}
                          onClick={() => moveOrder(i, i + 1)}
                          className={secondaryBtn}
                        >
                          ↓
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            {!revealed && (
              <button
                type="button"
                onClick={() => submitAnswer(order)}
                className="mt-1 w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                Submit answer
              </button>
            )}
          </div>
        )}

        {/* Fill in the blank */}
        {current.type === 'fillblank' && (
          <form
            className="mt-4 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!revealed) submitAnswer(textAnswer);
            }}
          >
            <label htmlFor="fillblank-answer" className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Your answer
            </label>
            <input
              id="fillblank-answer"
              type="text"
              value={textAnswer}
              disabled={revealed}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(e) => setTextAnswer(e.target.value)}
              placeholder="Type your answer"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-600 focus:border-sky-500 focus:outline-none disabled:opacity-70"
            />
            {current.tags.includes('command') && (
              <p className="text-[11px] text-slate-500">
                Case does not matter. Standard IOS abbreviations are accepted (for example, "sh ip int br").
              </p>
            )}
            {!revealed && (
              <button
                type="submit"
                disabled={textAnswer.trim() === ''}
                className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Submit answer
              </button>
            )}
          </form>
        )}

        {/* Feedback */}
        {revealed && (
          <div
            role="status"
            className={`mt-4 rounded-xl border p-4 ${
              correctNow ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-rose-500/50 bg-rose-500/10'
            }`}
          >
            <p className={`text-sm font-semibold ${correctNow ? 'text-emerald-200' : 'text-rose-200'}`}>
              {correctNow ? 'Correct' : 'Not quite'}
            </p>
            <p className="mt-1 text-sm text-slate-100">
              <span className="font-semibold">Correct answer:</span> <InlineText text={answerText(current)} />
            </p>
            {correctNow && confidence === 'guessed' && (
              <p className="mt-1 text-xs font-semibold text-amber-200">
                You marked this as a guess. Read the explanation to turn it into knowledge.
              </p>
            )}
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              <span className="font-semibold text-slate-100">Why: </span>
              <InlineText text={current.explanation} />
            </p>

            {wrongNotes.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Why each wrong option is wrong
                </p>
                <ul className="mt-1 space-y-1.5 text-sm text-slate-300">
                  {wrongNotes.map((note) => (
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

            <div className="mt-3 border-t border-slate-700/60 pt-3">
              {lesson ? (
                <Link to={`/learn/lesson/${current.topicId}`} className="text-sm font-semibold text-sky-300 underline hover:text-sky-200">
                  Open lesson: {lesson.title}
                </Link>
              ) : (
                <p className="text-xs text-slate-400">
                  Lesson for topic {current.topicId} is not written yet.{' '}
                  <Link
                    to={`/learn/domain/${current.topicId.split('.')[0]}`}
                    className="text-sky-300 underline hover:text-sky-200"
                  >
                    See Domain {current.topicId.split('.')[0]} topics
                  </Link>
                </p>
              )}
            </div>

            {!correctNow && (
              <div className="mt-3 rounded-lg border border-slate-700 bg-slate-950/40 p-3">
                {whySaved ? (
                  <p className="text-xs text-emerald-300">
                    Saved for error analysis: {WHY_MISSED_LABELS[whySaved]}
                    {whySaved === 'confusion' && whyNote ? ` (${whyNote})` : ''}
                  </p>
                ) : (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Why did you miss it?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void saveWhyMissed('misread')}
                        className={secondaryBtn}
                      >
                        Misread
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveWhyMissed('knowledge-gap')}
                        className={secondaryBtn}
                      >
                        Knowledge gap
                      </button>
                      <button
                        type="button"
                        onClick={() => setWhyConfused(true)}
                        className={secondaryBtn}
                        aria-pressed={whyConfused}
                      >
                        Confused with something
                      </button>
                    </div>
                    {whyConfused && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <label htmlFor="why-confused-with" className="sr-only">
                          Confused with what?
                        </label>
                        <input
                          id="why-confused-with"
                          type="text"
                          value={whyNote}
                          onChange={(e) => setWhyNote(e.target.value)}
                          placeholder="Example: RADIUS or TACACS+"
                          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void saveWhyMissed('confusion', whyNote)}
                          className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                        >
                          Save tag
                        </button>
                      </div>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">
                      Optional. This feeds your error analysis on the Progress page.
                    </p>
                  </>
                )}
              </div>
            )}

            <div className="mt-3">
              {!reportOpen && !reportDone && (
                <button type="button" onClick={() => setReportOpen(true)} className={secondaryBtn}>
                  Report an error
                </button>
              )}
              {reportDone && (
                <p className="text-xs text-emerald-300">Report saved on this device. Thank you.</p>
              )}
              {reportOpen && (
                <div className="space-y-2 rounded-lg border border-slate-700 bg-slate-950/60 p-3">
                  <label htmlFor="report-reason" className="block text-xs font-semibold text-slate-300">
                    What is wrong with this question?
                  </label>
                  <textarea
                    id="report-reason"
                    rows={2}
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder="Example: the answer key is wrong, or the output has a typo."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void saveReport()}
                      className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                    >
                      Save report
                    </button>
                    <button type="button" onClick={() => setReportOpen(false)} className={secondaryBtn}>
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Reports stay on this device. There is no server in this version.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {revealed && (
          <button
            type="button"
            onClick={() => void next()}
            className="mt-4 w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            {index >= questions.length - 1 ? 'See results' : 'Next question'}
          </button>
        )}
      </section>
    </div>
  );
}
