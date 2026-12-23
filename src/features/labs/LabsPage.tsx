import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LAB_TYPE_LABELS, builtinLabs, type SimLab } from '../../lib/labs';

type Filter = 'all' | SimLab['type'];

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'configure', label: 'Configure' },
  { value: 'troubleshoot', label: 'Troubleshoot' },
  { value: 'interpret', label: 'Interpret' },
];

const TYPE_STYLES: Record<SimLab['type'], string> = {
  configure: 'border-sky-500/50 bg-sky-500/10 text-sky-300',
  troubleshoot: 'border-amber-500/50 bg-amber-500/10 text-amber-300',
  interpret: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
};

export default function LabsPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const labs = filter === 'all' ? builtinLabs : builtinLabs.filter((l) => l.type === filter);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-50">Labs</h2>
        <p className="mt-1 text-sm text-slate-400">
          Command-line and troubleshooting practice for CCNA v2.0. Type real IOS commands in a simulated terminal,
          find and fix faults, or interpret show output. Validators check the final device state, not the text you
          type.
        </p>
      </div>

      <p
        role="note"
        className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-200"
      >
        Simulator. Behavior is simplified; real IOS may differ.
      </p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter labs by type">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 ${
              filter === f.value
                ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
            }`}
          >
            {f.label} ({f.value === 'all' ? builtinLabs.length : builtinLabs.filter((l) => l.type === f.value).length})
          </button>
        ))}
      </div>

      <ul className="space-y-3">
        {labs.map((lab) => (
          <li key={lab.id}>
            <Link
              to={`/labs/${lab.id}`}
              className="block rounded-2xl border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`rounded-full border px-2 py-0.5 font-semibold ${TYPE_STYLES[lab.type]}`}>
                  {LAB_TYPE_LABELS[lab.type]}
                </span>
                <span className="text-slate-400">Topic {lab.topicId}</span>
                <span className="text-slate-500">Level {lab.difficulty}</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-100">{lab.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{lab.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
