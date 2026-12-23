import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { lessonForTopic } from '../../lib/lessons';
import { useLessonProgress } from '../../lib/lessonProgress';
import { cheatSheets } from '../../data/cheatsheets';

export default function DomainPage() {
  const { domainId = '' } = useParams();
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const entries = useLessonProgress((s) => s.entries);
  const load = useLessonProgress((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  const bp = getBlueprint(blueprintVersion);
  const domain = bp.domains.find((d) => d.id.split('.')[0] === domainId);

  if (!domain) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-50">Domain not found</h2>
        <p className="text-sm text-slate-400">This domain is not part of blueprint {bp.version}.</p>
        <Link to="/learn" className="inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Back to Learn
        </Link>
      </div>
    );
  }

  const prefix = domain.id.split('.')[0];
  const topics = bp.topics.filter((t) => t.id.split('.')[0] === prefix);
  const sheets = cheatSheets.filter((s) => s.domainId === domain.id);

  return (
    <div className="space-y-4">
      <Link to="/learn" className="inline-block text-sm text-sky-400 hover:text-sky-300">
        ← All domains
      </Link>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-400">
          Domain {domain.id} · {domain.weight}% of the exam
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-50">{domain.name}</h2>
        <p className="mt-1 text-sm text-slate-400">
          {topics.length} topic{topics.length === 1 ? '' : 's'} in blueprint {bp.version}.
        </p>
      </div>

      <ul className="space-y-2">
        {topics.map((topic) => {
          const lesson = lessonForTopic(topic.id);
          const entry = lesson ? entries[lesson.id] : undefined;
          return (
            <li key={topic.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-slate-500">Topic {topic.id}</p>
                  <p className="mt-0.5 text-sm font-medium text-slate-100">{topic.title}</p>
                  {topic.subtopics && topic.subtopics.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-400">
                      {topic.subtopics.map((sub) => (
                        <li key={sub.id}>
                          <span className="mr-1.5 font-mono text-slate-500">{sub.id}</span>
                          {sub.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {entry?.completed && (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      Completed
                    </span>
                  )}
                  {entry?.bookmarked && (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                      Bookmarked
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-3">
                {lesson ? (
                  <Link
                    to={`/learn/lesson/${topic.id}`}
                    className="inline-block rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    Open lesson
                  </Link>
                ) : (
                  <span className="text-xs text-slate-500">Lesson not written yet.</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {sheets.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Cheat sheets</h3>
          <ul className="space-y-2">
            {sheets.map((sheet) => (
              <li key={sheet.id}>
                <Link
                  to={`/learn/cheatsheets/${sheet.id}`}
                  className="block rounded-xl border border-slate-800 bg-slate-900 p-3 hover:border-sky-500/60"
                >
                  <p className="text-sm font-medium text-slate-100">{sheet.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{sheet.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
