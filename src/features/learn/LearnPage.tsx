import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { lessonForTopic } from '../../lib/lessons';
import { useLessonProgress } from '../../lib/lessonProgress';

export default function LearnPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const entries = useLessonProgress((s) => s.entries);
  const load = useLessonProgress((s) => s.load);
  const bp = getBlueprint(blueprintVersion);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-50">Learn</h2>
          <p className="mt-1 text-sm text-slate-400">
            Pick a domain, then a topic, to open its lesson. Blueprint {bp.version}.
          </p>
        </div>
        <Link
          to="/learn/cheatsheets"
          className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-500/60"
        >
          Cheat sheets
        </Link>
      </div>
      <ul className="space-y-3">
        {bp.domains.map((domain) => {
          const prefix = domain.id.split('.')[0];
          const topics = bp.topics.filter((t) => t.id.split('.')[0] === prefix);
          const completed = topics.filter((t) => {
            const lesson = lessonForTopic(t.id);
            return lesson ? entries[lesson.id]?.completed === true : false;
          }).length;
          const pct = topics.length ? Math.round((completed / topics.length) * 100) : 0;
          return (
            <li key={domain.id}>
              <Link
                to={`/learn/domain/${prefix}`}
                className="block rounded-2xl border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold text-slate-50">
                    {domain.id} {domain.name}
                  </p>
                  <span className="shrink-0 rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-300">
                    {domain.weight}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {topics.length} topic{topics.length === 1 ? '' : 's'} · {pct}% complete
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
                  <div className="h-full rounded-full bg-sky-400" style={{ width: `${pct}%` }} />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
