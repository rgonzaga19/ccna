import { Link, useParams } from 'react-router-dom';
import { getCheatSheet, type CheatSheetSection } from '../../data/cheatsheets';

function InlineCode({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code key={i} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-900">
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function SheetSection({ section }: { section: CheatSheetSection }) {
  return (
    <section className="break-inside-avoid">
      <h3 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wide text-slate-800">
        {section.heading}
      </h3>
      {section.intro && <p className="mt-2 text-sm text-slate-700">{section.intro}</p>}
      {section.columns && section.rows && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                {section.columns.map((col) => (
                  <th key={col} scope="col" className="border border-slate-300 bg-slate-100 px-2 py-1 font-semibold text-slate-900">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="border border-slate-300 px-2 py-1 align-top text-slate-800">
                      <InlineCode text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.bullets && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800 marker:text-slate-500">
          {section.bullets.map((b, i) => (
            <li key={i}>
              <InlineCode text={b} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function CheatSheetPage() {
  const { sheetId = '' } = useParams();
  const sheet = getCheatSheet(sheetId);

  if (!sheet) {
    return (
      <div className="space-y-4">
        <Link to="/learn/cheatsheets" className="inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Cheat sheets
        </Link>
        <h2 className="text-xl font-bold text-slate-50">Cheat sheet not found</h2>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-2">
        <Link to="/learn/cheatsheets" className="text-sm text-sky-400 hover:text-sky-300">
          ← Cheat sheets
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
        >
          Print
        </button>
      </div>
      <article className="print-sheet rounded-2xl bg-white p-6 text-slate-900 shadow-lg">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">
          CCNA Reviewer cheat sheet · Domain {sheet.domainId}
        </p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">{sheet.title}</h2>
        <p className="mt-1 text-sm text-slate-600">{sheet.summary}</p>
        <div className="mt-5 space-y-5">
          {sheet.sections.map((section) => (
            <SheetSection key={section.heading} section={section} />
          ))}
        </div>
      </article>
    </div>
  );
}
