import { Link } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import {
  ansibleModules,
  assistantReviews,
  flashModules,
  promptSelections,
  syslogLines,
} from '../../lib/aiContent';
import { PageHeader, PracticeNote } from './ui';

export default function AiDomainPage() {
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const bp = getBlueprint(blueprintVersion);
  const hasDomain5 = bp.topics.some((t) => t.id.startsWith('5.'));

  const links = [
    {
      to: '/ai/review',
      title: 'Review AI assistant output',
      topic: '5.1',
      count: `${assistantReviews.length} scenarios`,
      text: 'Read a fault scenario and an AI diagnosis. Decide to accept, modify, or reject it, and give the reason.',
    },
    {
      to: '/ai/prompts',
      title: 'Choose the best prompt',
      topic: '5.2',
      count: `${promptSelections.length} drills`,
      text: 'Pick the best prompt for a network-operations task from 3 or 4 candidates. Check data classification, persona, instructions, and output format.',
    },
    {
      to: '/ai/syslog',
      title: 'Syslog interpreter',
      topic: '5.6',
      count: `${syslogLines.length} lines`,
      text: 'Parse a line into facility, severity level (0-7), severity name, mnemonic, and message. Then test yourself on real-style lines.',
    },
    {
      to: '/ai/flash',
      title: 'SNMP and management approaches',
      topic: '5.3, 5.4',
      count: `${flashModules.length} flash modules`,
      text: 'Flash modules for network management approaches and SNMP versions, operations, and security.',
    },
    {
      to: '/ai/flash/mod-ansible',
      title: 'Mini Ansible lab',
      topic: '5.5',
      count: `${ansibleModules.reduce((n, m) => n + m.tasks.length, 0)} tasks`,
      text: 'Read a playbook, predict its effect, then fix a broken task.',
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Domain 5"
        title="AI practice"
        intro="Practice for the AI and automation topics: reviewing AI output, prompt selection, Ansible, SNMP, and syslog. All content is original exam practice. It is not vendor documentation. Read it with care while it is marked for review."
      />

      <PracticeNote>
        These exercises are exam practice. They do not replace vendor documentation or a real lab. Always check AI
        output against device evidence before you use it on a network.
      </PracticeNote>

      {!hasDomain5 && (
        <p
          role="alert"
          className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-200"
        >
          Your selected blueprint is {bp.version}. Domain 5 (AI and automation) is only in blueprint v2.0. Switch to
          v2.0 in Settings if your exam is on or after {bp.version === 'v1.1' ? 'the v2.0 start date' : 'the v2.0 date'}.
        </p>
      )}

      <ul className="space-y-3">
        {links.map((l) => (
          <li key={l.to}>
            <Link
              to={l.to}
              className="block rounded-2xl border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-sky-500/60 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="font-semibold text-sky-300">Topic {l.topic}</span>
                <span className="text-slate-500">{l.count}</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-100">{l.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{l.text}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
