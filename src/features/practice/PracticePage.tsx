import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { builtinQuestions, questionTopicTitle } from '../../lib/questions';
import { usePracticeProgress } from '../../lib/practiceProgress';
import {
  DOMAIN_DRILL_SIZE,
  QUICK5_SIZE,
  TOPIC_DRILL_SIZE,
  WEAK_SPOT_SIZE,
  localDateKey,
  topicAccuracy,
} from '../../lib/practiceEngine';

const selectCls =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none';

const startCls =
  'block rounded-xl bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300';

const disabledCls =
  'block rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-center text-sm text-slate-500';

export default function PracticePage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const bp = getBlueprint('v2.0');
  const displayVersion = getBlueprint(blueprintVersion);
  const entries = usePracticeProgress((s) => s.entries);
  const loaded = usePracticeProgress((s) => s.loaded);
  const load = usePracticeProgress((s) => s.load);
  const quick5LastDate = usePracticeProgress((s) => s.quick5LastDate);

  const topicIds = useMemo(() => {
    const ids: string[] = [];
    for (const q of builtinQuestions) if (!ids.includes(q.topicId)) ids.push(q.topicId);
    return ids.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, []);
  const domainIds = useMemo(() => [...new Set(topicIds.map((id) => id.split('.')[0]))], [topicIds]);

  const [topic, setTopic] = useState(topicIds[0] ?? '');
  const [domain, setDomain] = useState(domainIds[0] ?? '');

  useEffect(() => {
    void load();
  }, [load]);

  const total = builtinQuestions.length;
  const answered = Object.keys(entries).length;
  const totalAttempts = Object.values(entries).reduce((sum, e) => sum + e.attempts, 0);
  const totalCorrect = Object.values(entries).reduce((sum, e) => sum + e.correct, 0);
  const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null;
  const wrongCount = Object.values(entries).filter((e) => e.lastCorrect === false).length;
  const today = localDateKey();
  const quick5DoneToday = quick5LastDate === today;

  const weakTopics = useMemo(
    () =>
      topicAccuracy(entries)
        .filter((s) => builtinQuestions.some((q) => q.topicId === s.topicId))
        .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts || a.topicId.localeCompare(b.topicId)),
    [entries],
  );

  const topicCount = (id: string) => builtinQuestions.filter((q) => q.topicId === id).length;
  const domainCount = (id: string) => builtinQuestions.filter((q) => q.topicId.split('.')[0] === id).length;
  const selectedTopicCount = topicCount(topic);
  const selectedDomainCount = domainCount(domain);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-50">Practice</h2>
          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
            Draft questions · not yet reviewed
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Question bank for v2.0 Domains 1 and 2 ({total} questions). Every answer gives instant feedback, an
          explanation, and the linked lesson.
        </p>
        {blueprintVersion === 'v1.1' && (
          <p role="note" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            Your blueprint is {displayVersion.version}, but this question bank uses v2.0 topic IDs. Switch to v2.0 in
            Settings for matching topics.
          </p>
        )}
        <Link
          to="/exam"
          className="mt-3 inline-block text-sm font-semibold text-sky-400 underline hover:text-sky-300"
        >
          Take the timed mock exam →
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3" aria-label="Practice overview">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Question bank</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{total}</p>
          <p className="text-xs text-slate-500">Domains 1 and 2</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Tried</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">
            {answered}
            <span className="text-base font-semibold text-slate-500"> / {total}</span>
          </p>
          <p className="text-xs text-slate-500">questions answered at least once</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Accuracy so far</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{accuracy === null ? '—' : `${accuracy}%`}</p>
          <p className="text-xs text-slate-500">
            {totalAttempts > 0 ? `${totalCorrect} of ${totalAttempts} answers correct` : 'No answers yet'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">To review</p>
          <p className="mt-1 text-3xl font-bold text-slate-50">{wrongCount}</p>
          <p className="text-xs text-slate-500">wrong on your latest try</p>
        </div>
      </section>

      <section className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4" aria-labelledby="quick5-heading">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="quick5-heading" className="text-base font-semibold text-slate-50">
              Quick 5
            </h3>
            <p className="mt-1 text-sm text-slate-300">
              {QUICK5_SIZE} mixed questions for today. The same set stays all day, then it changes at local midnight.
            </p>
          </div>
          {quick5DoneToday && (
            <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              Done today
            </span>
          )}
        </div>
        <Link to="/practice/session?mode=quick5" className={`mt-3 ${startCls}`}>
          {quick5DoneToday ? 'Practice Quick 5 again' : 'Start Quick 5'}
        </Link>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="topic-drill-heading">
        <h3 id="topic-drill-heading" className="text-sm font-semibold text-slate-100">
          Topic drill
        </h3>
        <p className="text-xs text-slate-500">
          {TOPIC_DRILL_SIZE} questions from one topic. Best after you read a lesson.
        </p>
        <div>
          <label htmlFor="drill-topic" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Topic
          </label>
          <select id="drill-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={selectCls}>
            {topicIds.map((id) => (
              <option key={id} value={id}>
                {id} {questionTopicTitle(bp, id)} ({topicCount(id)} questions)
              </option>
            ))}
          </select>
        </div>
        {selectedTopicCount > 0 ? (
          <Link to={`/practice/session?mode=topic&topic=${encodeURIComponent(topic)}`} className={startCls}>
            Start topic drill ({Math.min(TOPIC_DRILL_SIZE, selectedTopicCount)} questions)
          </Link>
        ) : (
          <p className={disabledCls}>No questions for this topic yet.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="domain-drill-heading">
        <h3 id="domain-drill-heading" className="text-sm font-semibold text-slate-100">
          Domain drill
        </h3>
        <p className="text-xs text-slate-500">
          {DOMAIN_DRILL_SIZE} mixed questions from one domain. Questions are spread across all topics in the domain.
        </p>
        <div>
          <label htmlFor="drill-domain" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Domain
          </label>
          <select id="drill-domain" value={domain} onChange={(e) => setDomain(e.target.value)} className={selectCls}>
            {domainIds.map((id) => {
              const d = bp.domains.find((x) => x.id.split('.')[0] === id);
              return (
                <option key={id} value={id}>
                  {id}.0 {d?.name ?? ''} ({domainCount(id)} questions)
                </option>
              );
            })}
          </select>
        </div>
        {selectedDomainCount > 0 ? (
          <Link to={`/practice/session?mode=domain&domain=${encodeURIComponent(domain)}`} className={startCls}>
            Start domain drill ({Math.min(DOMAIN_DRILL_SIZE, selectedDomainCount)} questions)
          </Link>
        ) : (
          <p className={disabledCls}>No questions for this domain yet.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="weak-heading">
        <h3 id="weak-heading" className="text-sm font-semibold text-slate-100">
          Weak-spots
        </h3>
        <p className="text-xs text-slate-500">
          Up to {WEAK_SPOT_SIZE} questions from the topics where your accuracy is lowest.
        </p>
        {!loaded ? (
          <p className="text-sm text-slate-400">Loading your practice history...</p>
        ) : weakTopics.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm text-slate-400">
            Answer some questions first. Weak-spots needs your accuracy by topic.
          </p>
        ) : (
          <>
            <ul className="space-y-1 text-sm text-slate-300">
              {weakTopics.slice(0, 3).map((s) => (
                <li key={s.topicId} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">
                    <span className="mr-2 font-mono text-xs text-slate-500">{s.topicId}</span>
                    {questionTopicTitle(bp, s.topicId)}
                  </span>
                  <span className="shrink-0 font-semibold text-amber-200">{Math.round(s.accuracy * 100)}%</span>
                </li>
              ))}
            </ul>
            <Link to="/practice/session?mode=weak" className={startCls}>
              Start weak-spots drill
            </Link>
          </>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-labelledby="mistakes-heading">
        <h3 id="mistakes-heading" className="text-sm font-semibold text-slate-100">
          Mistake review
        </h3>
        <p className="text-xs text-slate-500">
          Only the questions you got wrong on your latest try. A correct retry removes the question from this list.
        </p>
        {wrongCount > 0 ? (
          <Link to="/practice/session?mode=mistakes" className={startCls}>
            Review {wrongCount} mistake{wrongCount === 1 ? '' : 's'}
          </Link>
        ) : (
          <p className={disabledCls}>No mistakes to review. Questions you miss appear here.</p>
        )}
      </section>
    </div>
  );
}
