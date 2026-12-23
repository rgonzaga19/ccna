import { Link } from 'react-router-dom';
import { ansibleModules, flashModules } from '../../lib/aiContent';
import { BackLink, PageHeader, PracticeNote, TopicBadge } from './ui';

export default function AiFlashPage() {
  const modules = [...flashModules, ...ansibleModules];
  return (
    <div className="space-y-4">
      <BackLink to="/ai">AI practice</BackLink>
      <PageHeader
        eyebrow="Topics 5.3, 5.4, 5.5"
        title="Flash modules"
        intro="Short modules for network management approaches, SNMP, and Ansible. Each module has cards to read, then quick checks."
      />
      <PracticeNote>Original exam practice, not vendor documentation.</PracticeNote>
      <ul className="space-y-3">
        {modules.map((m) => (
          <li key={m.id}>
            <Link
              to={`/ai/flash/${m.id}`}
              className="block rounded-2xl border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <TopicBadge topicId={m.topicId} />
                <span className="text-slate-500">
                  {m.kind === 'flash'
                    ? `${m.cards.length} cards · ${m.checks.length} checks`
                    : `${m.tasks.length} tasks · ${m.tasks.filter((t) => t.mode === 'fix').length} to fix`}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-100">{m.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{m.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
