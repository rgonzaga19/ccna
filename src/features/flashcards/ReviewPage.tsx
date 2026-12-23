import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { builtinFlashcards, cardTopicTitle, cardTypeLabel, clozeParts } from '../../lib/flashcards';
import { useFlashcardProgress, type CardProgressEntry } from '../../lib/flashcardProgress';
import { useCustomCards } from '../../lib/customCards';
import { buildQueue, countIntroducedToday } from '../../lib/flashcardQueue';
import { filterCards, filtersFromQuery, hasActiveFilters } from '../../lib/flashcardFilters';
import { formatInterval, scheduleCard, type CardSchedule, type Rating } from '../../lib/sm2';
import type { WhyMissed } from '../../lib/schemas';

const WHY_OPTIONS: { value: WhyMissed; label: string }[] = [
  { value: 'misread', label: 'Misread the card' },
  { value: 'knowledge-gap', label: "Don't know it" },
  { value: 'confusion', label: 'Confused with something' },
];

const RATING_META: Record<Rating, { label: string; key: string; cls: string }> = {
  again: { label: 'Again', key: '1', cls: 'border-rose-500/60 bg-rose-500/10 text-rose-100 hover:bg-rose-500/20' },
  hard: { label: 'Hard', key: '2', cls: 'border-amber-500/60 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20' },
  good: { label: 'Good', key: '3', cls: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20' },
  easy: { label: 'Easy', key: '4', cls: 'border-sky-500/60 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20' },
};

function prevScheduleFor(entry: CardProgressEntry | undefined): CardSchedule | undefined {
  if (!entry || entry.attempts === 0 || !entry.dueAt) return undefined;
  return {
    ease: entry.ease,
    intervalDays: entry.intervalDays,
    repetitions: entry.repetitions,
    lapses: entry.lapses,
    dueAt: entry.dueAt,
  };
}

export default function ReviewPage() {
  const [searchParams] = useSearchParams();
  const filters = useMemo(() => filtersFromQuery(searchParams), [searchParams]);
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const newCardsPerDay = useSettings((s) => s.newCardsPerDay);
  const bp = getBlueprint(blueprintVersion);

  const entries = useFlashcardProgress((s) => s.entries);
  const loaded = useFlashcardProgress((s) => s.loaded);
  const loadProgress = useFlashcardProgress((s) => s.load);
  const review = useFlashcardProgress((s) => s.review);
  const setBookmarked = useFlashcardProgress((s) => s.setBookmarked);
  const setWhyMissed = useFlashcardProgress((s) => s.setWhyMissed);
  const customCards = useCustomCards((s) => s.cards);
  const customLoaded = useCustomCards((s) => s.loaded);
  const loadCustom = useCustomCards((s) => s.load);

  const [queue, setQueue] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [stats, setStats] = useState<Record<Rating, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [pendingWhy, setPendingWhy] = useState<{ cardId: string; topicId: string } | null>(null);
  const [confusedMode, setConfusedMode] = useState(false);
  const [confusedNote, setConfusedNote] = useState('');
  const requeuedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void loadProgress();
    void loadCustom();
  }, [loadProgress, loadCustom]);

  useEffect(() => {
    if (queue !== null || !loaded || !customLoaded) return;
    const all = [...builtinFlashcards, ...customCards];
    const filtered = filterCards(all, entries, filters);
    const now = new Date();
    const result = buildQueue(filtered, entries, {
      newPerDay: newCardsPerDay,
      introducedToday: countIntroducedToday(entries, now),
      now,
    });
    setQueue(result.items.map((item) => item.card.id));
  }, [queue, loaded, customLoaded, customCards, entries, filters, newCardsPerDay]);

  const cardMap = useMemo(() => {
    const map = new Map<string, (typeof builtinFlashcards)[number]>();
    for (const c of builtinFlashcards) map.set(c.id, c);
    for (const c of customCards) map.set(c.id, c);
    return map;
  }, [customCards]);

  const current = queue && index < queue.length ? cardMap.get(queue[index]) : undefined;
  const done = queue !== null && queue.length > 0 && index >= queue.length;
  const entry = current ? entries[current.id] : undefined;
  const prev = prevScheduleFor(entry);
  const now = new Date();

  const advance = (cardId: string, rating: Rating) => {
    if (rating === 'again' && !requeuedRef.current.has(cardId)) {
      requeuedRef.current.add(cardId);
      setQueue((q) => (q ? [...q, cardId] : q));
    }
    setRevealed(false);
    setPendingWhy(null);
    setConfusedMode(false);
    setConfusedNote('');
    setIndex((i) => i + 1);
  };

  const onRate = async (rating: Rating) => {
    if (!current) return;
    await review(current.id, current.topicId, rating);
    setStats((s) => ({ ...s, [rating]: s[rating] + 1 }));
    if (rating === 'again') {
      setPendingWhy({ cardId: current.id, topicId: current.topicId });
    } else {
      advance(current.id, rating);
    }
  };

  const saveWhy = async (why: WhyMissed, note?: string) => {
    if (!pendingWhy) return;
    await setWhyMissed(pendingWhy.cardId, pendingWhy.topicId, why, note);
    advance(pendingWhy.cardId, 'again');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!current || pendingWhy) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!revealed) {
        if ((e.key === ' ' || e.key === 'Enter') && !(target && target.tagName === 'BUTTON')) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }
      const map: Record<string, Rating> = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };
      const rating = map[e.key];
      if (rating) {
        e.preventDefault();
        void onRate(rating);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const restart = () => {
    requeuedRef.current = new Set();
    setStats({ again: 0, hard: 0, good: 0, easy: 0 });
    setIndex(0);
    setRevealed(false);
    setPendingWhy(null);
    setConfusedMode(false);
    setConfusedNote('');
    setQueue(null);
  };

  const backLink = (
    <Link to="/flashcards" className="text-sm text-sky-400 hover:text-sky-300">
      ← Back to flashcards
    </Link>
  );

  if (queue === null) {
    return (
      <div className="space-y-4">
        {backLink}
        <p className="text-sm text-slate-400">Loading cards...</p>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="space-y-4">
        {backLink}
        <h2 className="text-xl font-bold text-slate-50">Nothing to study right now</h2>
        <p className="text-sm text-slate-400">
          {hasActiveFilters(filters)
            ? 'No cards match these filters, or nothing is due with them. Go back and change the filters.'
            : 'No cards are due today. Come back later, or raise the new-card limit in Settings.'}
        </p>
      </div>
    );
  }

  if (done || !current) {
    return (
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-slate-50">Session complete</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['again', 'hard', 'good', 'easy'] as Rating[]).map((r) => (
            <div key={r} className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{RATING_META[r].label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-50">{stats[r]}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={restart}
            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            Study again
          </button>
          <Link
            to="/flashcards"
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Back to flashcards
          </Link>
        </div>
      </div>
    );
  }

  if (pendingWhy) {
    return (
      <div className="space-y-5">
        {backLink}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-lg font-semibold text-slate-50">Why did you miss it?</h2>
          <p className="mt-1 text-sm text-slate-400">
            The tag is saved with this card for your progress report later. You can also skip it.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {WHY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  if (opt.value === 'confusion') setConfusedMode(true);
                  else void saveWhy(opt.value);
                }}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
                  opt.value === 'confusion' && confusedMode
                    ? 'border-sky-500 bg-sky-500/10 text-sky-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-100 hover:border-sky-500/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {confusedMode && (
            <div className="mt-4 space-y-2">
              <label htmlFor="confused-with" className="block text-xs font-semibold text-slate-300">
                Confused with what? (for example: RADIUS or TACACS+)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="confused-with"
                  type="text"
                  value={confusedNote}
                  onChange={(e) => setConfusedNote(e.target.value)}
                  placeholder="Other term or concept"
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void saveWhy('confusion', confusedNote)}
                  className="rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
                >
                  Save tag
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => advance(pendingWhy.cardId, 'again')}
            className="mt-4 text-xs font-semibold text-slate-400 underline hover:text-slate-200"
          >
            Skip tag
          </button>
        </section>
      </div>
    );
  }

  const bookmarked = entry?.bookmarked === true;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        {backLink}
        <span className="text-xs font-semibold text-slate-400" aria-live="polite">
          Card {index + 1} of {queue.length}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-300">
          {cardTypeLabel(current.type)}
        </span>
        <span className="rounded-full border border-slate-700 px-2 py-0.5 text-slate-400">
          {current.topicId} · {cardTopicTitle(bp, current.topicId)}
        </span>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5" aria-label="Flashcard">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {current.type === 'command' ? (
              <>
                <p className="mb-2 text-sm text-slate-400">What does this command do, and when do you use it?</p>
                <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-sm text-sky-300">
                  <code>{current.front}</code>
                </pre>
              </>
            ) : current.type === 'cloze' ? (
              <p className="text-lg font-medium leading-relaxed text-slate-50">
                {clozeParts(current.front).map((part, i) =>
                  part.blank ? (
                    revealed ? (
                      <span key={i} className="font-semibold text-emerald-300 underline decoration-emerald-500/60">
                        {part.text}
                      </span>
                    ) : (
                      <span
                        key={i}
                        className="mx-1 inline-block rounded bg-slate-800 px-3 text-slate-500"
                        aria-label="blank"
                      >
                        ______
                      </span>
                    )
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )}
              </p>
            ) : (
              <p className="whitespace-pre-wrap text-lg font-medium leading-relaxed text-slate-50">{current.front}</p>
            )}
          </div>
          <button
            type="button"
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this card'}
            onClick={() => void setBookmarked(current.id, current.topicId, !bookmarked)}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              bookmarked
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60'
            }`}
          >
            {bookmarked ? '★' : '☆'}
          </button>
        </div>

        {revealed && (
          <div className="mt-5 border-t border-slate-800 pt-4" role="status">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Answer</p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{current.back}</p>
            {current.tags.length > 0 && (
              <p className="mt-3 text-[11px] text-slate-500">Tags: {current.tags.join(', ')}</p>
            )}
          </div>
        )}
      </section>

      {!revealed ? (
        <div>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            Show answer
          </button>
          <p className="mt-2 text-center text-xs text-slate-500">Press Space to show the answer.</p>
        </div>
      ) : (
        <div>
          <p className="mb-2 text-center text-xs text-slate-500">How well did you recall it? Keys 1 to 4.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['again', 'hard', 'good', 'easy'] as Rating[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => void onRate(r)}
                className={`rounded-xl border px-3 py-3 text-center transition-colors ${RATING_META[r].cls}`}
              >
                <span className="block text-sm font-bold">
                  {RATING_META[r].label}{' '}
                  <span className="font-mono text-[10px] font-normal opacity-70">{RATING_META[r].key}</span>
                </span>
                <span className="mt-0.5 block text-[11px] opacity-80">
                  {formatInterval(scheduleCard(prev, r, now), now)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-center gap-4 text-xs text-slate-500" aria-label="Session totals so far">
        {(['again', 'hard', 'good', 'easy'] as Rating[]).map((r) => (
          <span key={r}>
            {RATING_META[r].label}: {stats[r]}
          </span>
        ))}
      </div>
    </div>
  );
}
