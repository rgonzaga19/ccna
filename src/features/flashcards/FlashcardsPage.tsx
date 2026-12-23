import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { blueprintList, getBlueprint, validTopicIds } from '../../lib/blueprints';
import { allTags, builtinFlashcards, cardTopicTitle, cardTypeLabel } from '../../lib/flashcards';
import { useFlashcardProgress } from '../../lib/flashcardProgress';
import { useCustomCards } from '../../lib/customCards';
import { buildQueue, countIntroducedToday } from '../../lib/flashcardQueue';
import { filterCards, filtersToQuery, hasActiveFilters, type CardFilters } from '../../lib/flashcardFilters';
import { csvFileName, flashcardsToCsv, parseFlashcardsCsv } from '../../lib/flashcardCsv';
import { isLeech } from '../../lib/sm2';

const selectCls =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none';

export default function FlashcardsPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const newCardsPerDay = useSettings((s) => s.newCardsPerDay);
  const bp = getBlueprint(blueprintVersion);

  const entries = useFlashcardProgress((s) => s.entries);
  const loadProgress = useFlashcardProgress((s) => s.load);
  const customCards = useCustomCards((s) => s.cards);
  const loadCustom = useCustomCards((s) => s.load);
  const addCards = useCustomCards((s) => s.addCards);
  const removeCard = useCustomCards((s) => s.removeCard);

  const [domain, setDomain] = useState('');
  const [topic, setTopic] = useState('');
  const [tag, setTag] = useState('');
  const [leeches, setLeeches] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  const [csvText, setCsvText] = useState('');
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [exportMessage, setExportMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadProgress();
    void loadCustom();
  }, [loadProgress, loadCustom]);

  const allCards = useMemo(() => [...builtinFlashcards, ...customCards], [customCards]);
  const tags = useMemo(() => allTags(allCards), [allCards]);
  const topicOptions = useMemo(
    () => (domain ? bp.topics.filter((t) => t.id.split('.')[0] === domain) : bp.topics),
    [bp, domain],
  );
  const validTopics = useMemo(() => {
    const set = new Set<string>();
    for (const b of blueprintList) for (const id of validTopicIds(b)) set.add(id);
    return set;
  }, []);

  const now = new Date();
  const filters: CardFilters = { domain, topic, tag, leeches, bookmarked };
  const filtered = filterCards(allCards, entries, filters);
  const queue = buildQueue(filtered, entries, {
    newPerDay: newCardsPerDay,
    introducedToday: countIntroducedToday(entries, now),
    now,
  });
  const deckQueue = buildQueue(allCards, entries, {
    newPerDay: newCardsPerDay,
    introducedToday: countIntroducedToday(entries, now),
    now,
  });
  const reviewedCount = allCards.filter((c) => (entries[c.id]?.attempts ?? 0) > 0).length;
  const leechCount = allCards.filter((c) => isLeech(entries[c.id])).length;
  const bookmarkedCount = allCards.filter((c) => entries[c.id]?.bookmarked === true).length;

  const resetFilters = () => {
    setDomain('');
    setTopic('');
    setTag('');
    setLeeches(false);
    setBookmarked(false);
  };

  const onDomainChange = (value: string) => {
    setDomain(value);
    if (value && topic && topic.split('.')[0] !== value) setTopic('');
  };

  const studyUrl = `/flashcards/review${filtersToQuery(filters) ? `?${filtersToQuery(filters)}` : ''}`;

  const exportCsv = () => {
    const csv = flashcardsToCsv(allCards);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFileName(new Date());
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportMessage(`Exported ${allCards.length} cards to a CSV file.`);
  };

  const onFileChange = async (file: File | undefined) => {
    if (!file) return;
    setCsvText(await file.text());
    setImportMessage(null);
    setImportErrors([]);
  };

  const importCsv = async () => {
    const result = parseFlashcardsCsv(csvText, validTopics, `custom-${Date.now().toString(36)}`);
    setImportErrors(result.errors);
    if (result.cards.length > 0) {
      await addCards(result.cards);
      setImportMessage(`Imported ${result.cards.length} card${result.cards.length === 1 ? '' : 's'} into your deck.`);
      setCsvText('');
      if (fileRef.current) fileRef.current.value = '';
    } else {
      setImportMessage(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-50">Flashcards</h2>
        <p className="mt-1 text-sm text-slate-400">
          Spaced repetition (SM-2). Rate each card Again, Hard, Good, or Easy. Blueprint {bp.version}.
        </p>
      </div>

      <section className="grid grid-cols-2 gap-3" aria-label="Deck overview">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Due today</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{deckQueue.dueCount}</p>
          <p className="text-xs text-slate-500">review cards ready now</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">New today</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">
            {deckQueue.newCount}
            <span className="text-base font-semibold text-slate-500"> / {newCardsPerDay}</span>
          </p>
          <p className="text-xs text-slate-500">limit set in Settings</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Learned</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">
            {reviewedCount}
            <span className="text-base font-semibold text-slate-500"> / {allCards.length}</span>
          </p>
          <p className="text-xs text-slate-500">cards reviewed at least once</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Leeches</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{leechCount}</p>
          <p className="text-xs text-slate-500">failed 4+ times</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="filters-heading">
        <div className="flex items-center justify-between">
          <h3 id="filters-heading" className="text-sm font-semibold text-slate-100">
            Study filters
          </h3>
          {hasActiveFilters(filters) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-sky-400 underline hover:text-sky-300"
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="filter-domain" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Domain
            </label>
            <select id="filter-domain" value={domain} onChange={(e) => onDomainChange(e.target.value)} className={selectCls}>
              <option value="">All domains</option>
              {bp.domains.map((d) => (
                <option key={d.id} value={d.id.split('.')[0]}>
                  {d.id} {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-topic" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Topic
            </label>
            <select id="filter-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={selectCls}>
              <option value="">All topics</option>
              {topicOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} {t.title.length > 48 ? `${t.title.slice(0, 48)}...` : t.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-tag" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Tag
            </label>
            <select id="filter-tag" value={tag} onChange={(e) => setTag(e.target.value)} className={selectCls}>
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={leeches}
              onChange={(e) => setLeeches(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            Leeches only ({leechCount})
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={bookmarked}
              onChange={(e) => setBookmarked(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            Bookmarked only ({bookmarkedCount})
          </label>
        </div>
        <p className="text-xs text-slate-400" role="status">
          {filtered.length} of {allCards.length} cards match. Queue: {queue.dueCount} due, {queue.newCount} new
          {queue.dueCount + queue.newCount > 0 ? `.` : ' - nothing to study with these filters.'}
        </p>
        {queue.items.length > 0 ? (
          <Link
            to={studyUrl}
            className="block rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            Study {queue.items.length} card{queue.items.length === 1 ? '' : 's'}
          </Link>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-center text-sm text-slate-400">
            No cards to study now. Clear the filters, come back later, or raise the new-card limit in Settings.
          </p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="deck-heading">
        <h3 id="deck-heading" className="text-sm font-semibold text-slate-100">
          My deck
        </h3>
        <Link
          to="/flashcards/new"
          className="block rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-sky-500/60"
        >
          + Create my own card
        </Link>

        <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">CSV export</h4>
          <p className="mt-1 text-xs text-slate-500">
            Download all cards (built-in and your own) as a CSV file. Columns: topicId,type,front,back,tags.
          </p>
          <button
            type="button"
            onClick={exportCsv}
            className="mt-3 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-500/60"
          >
            Export CSV
          </button>
          {exportMessage && (
            <p className="mt-2 text-xs text-emerald-300" role="status">
              {exportMessage}
            </p>
          )}
        </div>

        <details className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-400">
            CSV import
          </summary>
          <p className="mt-2 text-xs text-slate-500">
            Use the same columns: topicId,type,front,back,tags. Type is basic, cloze, or command. Separate tags with
            semicolons. For a cloze card, put the hidden part in {'{{c1::...}}'} in the front. A header row is
            optional. Put each field with commas or line breaks in double quotes.
          </p>
          <label htmlFor="csv-file" className="mt-3 block text-xs font-semibold text-slate-300">
            Choose a CSV file
          </label>
          <input
            ref={fileRef}
            id="csv-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void onFileChange(e.target.files?.[0])}
            className="mt-1 block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-100"
          />
          <label htmlFor="csv-text" className="mt-3 block text-xs font-semibold text-slate-300">
            Or paste CSV text
          </label>
          <textarea
            id="csv-text"
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'4.4,basic,What does an MX record identify?,The mail servers for a domain.,dns;records'}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void importCsv()}
            disabled={csvText.trim() === ''}
            className="mt-2 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Import cards
          </button>
          {importMessage && (
            <p className="mt-2 text-xs text-emerald-300" role="status">
              {importMessage}
            </p>
          )}
          {importErrors.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-300" role="alert">
              {importErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </details>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            My own cards ({customCards.length})
          </h4>
          {customCards.length === 0 && (
            <p className="mt-2 text-xs text-slate-500">No cards yet. Create one or import a CSV file.</p>
          )}
          <ul className="mt-2 space-y-2">
            {customCards.map((card) => (
              <li key={card.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500">
                    {card.topicId} · {cardTypeLabel(card.type)} · {cardTopicTitle(bp, card.topicId)}
                  </p>
                  <p className="mt-0.5 break-words text-sm text-slate-200">{card.front}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void removeCard(card.id)}
                  aria-label={`Delete card: ${card.front}`}
                  className="shrink-0 rounded-lg border border-slate-700 px-2 py-1 text-xs font-semibold text-rose-300 hover:border-rose-500/60"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
