import { useState, type FormEvent } from 'react';
import { syslogLines } from '../../lib/aiContent';
import {
  SYSLOG_FIELD_LABELS,
  SYSLOG_SEVERITIES,
  gradeSyslogLine,
  parseSyslogLine,
  type SyslogFieldId,
  type SyslogGrade,
  type SyslogPartResult,
} from '../../lib/syslog';
import { BackLink, PageHeader, PracticeNote, primaryBtn, smallBtn } from './ui';

const FIELD_ORDER: SyslogFieldId[] = ['facility', 'severity', 'severityName', 'mnemonic', 'message'];

const FIELD_HINTS: Record<SyslogFieldId, string> = {
  facility: 'For example: LINEPROTO',
  severity: 'One digit, 0 to 7',
  severityName: 'Name, for example: Informational',
  mnemonic: 'For example: UPDOWN',
  message: 'Text after the mnemonic, without the colon',
};

export default function SyslogPage() {
  return (
    <div className="space-y-4">
      <BackLink to="/ai">AI practice</BackLink>
      <PageHeader
        eyebrow="Topic 5.6"
        title="Syslog interpreter"
        intro="A Cisco IOS syslog line carries a facility, a severity level (0-7), a mnemonic, and a message. Parse lines in the tool, then test yourself in the quiz."
      />
      <PracticeNote>
        Original exam practice, not vendor documentation. The parser reads the line with a pattern. The quiz answers
        come from the parser, not from a fixed list.
      </PracticeNote>

      <details className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-slate-100">
          Severity level reference (0-7)
        </summary>
        <table className="mt-3 w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400">
              <th scope="col" className="py-1 pr-2 font-semibold">Level</th>
              <th scope="col" className="py-1 pr-2 font-semibold">Name</th>
              <th scope="col" className="py-1 font-semibold">Meaning</th>
            </tr>
          </thead>
          <tbody>
            {SYSLOG_SEVERITIES.map((s) => (
              <tr key={s.level} className="border-t border-slate-800 text-slate-200">
                <td className="py-1 pr-2 font-mono">{s.level}</td>
                <td className="py-1 pr-2">{s.name}</td>
                <td className="py-1 text-slate-400">{s.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-500">
          Mnemonic: Emergency, Alert, Critical, Error, Warning, Notification, Informational, Debugging. Lower number
          means more severe. In %LINEPROTO-5-UPDOWN, the 5 is the severity.
        </p>
      </details>

      <ParseTool />

      <section className="space-y-3" aria-label="Syslog quiz">
        <h3 className="text-base font-semibold text-slate-50">Quiz: break down each line</h3>
        <p className="text-xs text-slate-400">
          Fill all five fields. Case does not matter, and message spacing is ignored.
        </p>
        {syslogLines.map((item, i) => (
          <SyslogQuizCard key={item.id} line={item.line} index={i} />
        ))}
      </section>
    </div>
  );
}

function ParseTool() {
  const [raw, setRaw] = useState(syslogLines[0]?.line ?? '');
  const parsed = parseSyslogLine(raw);
  const [checked, setChecked] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    setChecked(true);
  }

  const rows: { label: string; value: string }[] = parsed
    ? [
        { label: 'Timestamp', value: parsed.timestamp ?? '(none)' },
        { label: SYSLOG_FIELD_LABELS.facility, value: parsed.facility },
        { label: SYSLOG_FIELD_LABELS.severity, value: String(parsed.severity) },
        { label: SYSLOG_FIELD_LABELS.severityName, value: parsed.severityName },
        { label: SYSLOG_FIELD_LABELS.mnemonic, value: parsed.mnemonic },
        { label: SYSLOG_FIELD_LABELS.message, value: parsed.message },
      ]
    : [];

  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4" aria-label="Syslog parse tool">
      <h3 className="text-sm font-semibold text-slate-100">Parse a syslog line</h3>
      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="syslog-input" className="block text-xs text-slate-400">
          Paste a syslog line
        </label>
        <textarea
          id="syslog-input"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setChecked(false);
          }}
          rows={3}
          spellCheck={false}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryBtn}>
            Parse line
          </button>
          <button
            type="button"
            className={smallBtn}
            onClick={() => {
              setRaw(syslogLines[Math.floor(Math.random() * syslogLines.length)]?.line ?? '');
              setChecked(false);
            }}
          >
            Load a random line
          </button>
        </div>
      </form>

      {checked && (
        <div role="status" className="space-y-2">
          {parsed ? (
            <dl className="grid grid-cols-1 gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3 text-xs sm:grid-cols-[9rem_1fr]">
              {rows.map((r) => (
                <div key={r.label} className="contents">
                  <dt className="font-semibold text-emerald-300">{r.label}</dt>
                  <dd className="break-words font-mono text-slate-200">{r.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="rounded-xl border border-rose-500/50 bg-rose-500/10 p-3 text-sm text-rose-100">
              Not a valid syslog line. Look for the pattern %FACILITY-SEVERITY-MNEMONIC: message, where severity is
              one digit from 0 to 7.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function SyslogQuizCard({ line, index }: { line: string; index: number }) {
  const [values, setValues] = useState<Record<SyslogFieldId, string>>({
    facility: '',
    severity: '',
    severityName: '',
    mnemonic: '',
    message: '',
  });
  const [result, setResult] = useState<SyslogGrade | null>(null);
  const [error, setError] = useState(false);

  const canSubmit = FIELD_ORDER.every((f) => values[f].trim() !== '');

  function submit(e: FormEvent) {
    e.preventDefault();
    const graded = gradeSyslogLine(line, values);
    if (!graded) {
      setError(true);
      return;
    }
    setError(false);
    setResult(graded);
  }

  function reset() {
    setValues({ facility: '', severity: '', severityName: '', mnemonic: '', message: '' });
    setResult(null);
    setError(false);
  }

  const partsById = new Map<string, SyslogPartResult>();
  if (result) for (const p of result.parts) partsById.set(p.id, p);

  const correctCount = result ? result.parts.filter((p) => p.correct).length : 0;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <p className="text-[11px] font-semibold text-sky-300">
        Line {index + 1} of {syslogLines.length}
      </p>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
        <code>{line}</code>
      </pre>

      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FIELD_ORDER.map((field) => {
            const part = partsById.get(field);
            const inputId = `syslog-${index}-${field}`;
            return (
              <div key={field} className={field === 'message' ? 'sm:col-span-2' : ''}>
                <label htmlFor={inputId} className="block text-xs font-semibold text-slate-300">
                  {SYSLOG_FIELD_LABELS[field]}
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={values[field]}
                  onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
                  disabled={result !== null}
                  placeholder={FIELD_HINTS[field]}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`mt-1 w-full rounded-lg border bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none disabled:opacity-70 ${
                    part
                      ? part.correct
                        ? 'border-emerald-500'
                        : 'border-rose-500'
                      : 'border-slate-700 focus:border-sky-500'
                  }`}
                />
                {part && !part.correct && (
                  <p className="mt-1 text-xs text-rose-200">
                    Answer: <span className="font-mono">{part.correctAnswer}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-200">
            This stored line cannot be parsed. Report it for content review.
          </p>
        )}

        {result === null ? (
          <button type="submit" disabled={!canSubmit} className={`${primaryBtn} w-full`}>
            Check line
          </button>
        ) : (
          <div
            role="status"
            className={`space-y-2 rounded-xl border p-3 text-sm ${
              result.correct
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-100'
                : 'border-amber-500/50 bg-amber-500/10 text-amber-100'
            }`}
          >
            <p className="font-semibold">
              {result.correct ? 'Correct. All five fields match.' : `${correctCount} of 5 fields are correct.`}
            </p>
            <p className="text-xs text-slate-300">
              %{result.parsed.facility}-{result.parsed.severity}-{result.parsed.mnemonic}: the severity is{' '}
              {result.parsed.severity} ({result.parsed.severityName}), so the lower the number, the more severe.
            </p>
            <button type="button" onClick={reset} className={smallBtn}>
              Try again
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
