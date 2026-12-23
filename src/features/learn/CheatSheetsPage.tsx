import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { cheatSheets } from '../../data/cheatsheets';

export default function CheatSheetsPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const bp = getBlueprint(blueprintVersion);

  return (
    <div className="space-y-4">
      <Link to="/learn" className="inline-block text-sm text-sky-400 hover:text-sky-300">
        ← Back to Learn
      </Link>
      <div>
        <h2 className="text-xl font-bold text-slate-50">Cheat sheets</h2>
        <p className="mt-1 text-sm text-slate-400">
          One printable page per sheet. Open a sheet and use Print for paper or PDF.
        </p>
      </div>
      {bp.domains.map((domain) => {
        const sheets = cheatSheets.filter((s) => s.domainId === domain.id);
        if (sheets.length === 0) return null;
        return (
          <section key={domain.id} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {domain.id} {domain.name}
            </h3>
            <ul className="space-y-2">
              {sheets.map((sheet) => (
                <li key={sheet.id}>
                  <Link
                    to={`/learn/cheatsheets/${sheet.id}`}
                    className="block rounded-xl border border-slate-800 bg-slate-900 p-4 hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <p className="text-sm font-semibold text-slate-100">{sheet.title}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{sheet.summary}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
