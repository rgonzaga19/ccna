/**
 * Syslog line parser and grader (topic 5.6).
 * A Cisco IOS syslog line looks like:
 *   *Mar  1 00:00:23.763: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to down
 * The parser does the work. Quiz answers are never hard-coded.
 */

export interface SyslogSeverity {
  level: number;
  name: string;
  summary: string;
}

export const SYSLOG_SEVERITIES: SyslogSeverity[] = [
  { level: 0, name: 'Emergency', summary: 'System is unusable' },
  { level: 1, name: 'Alert', summary: 'Immediate action is needed' },
  { level: 2, name: 'Critical', summary: 'Critical condition' },
  { level: 3, name: 'Error', summary: 'Error condition' },
  { level: 4, name: 'Warning', summary: 'Warning condition' },
  { level: 5, name: 'Notification', summary: 'Normal event that is important' },
  { level: 6, name: 'Informational', summary: 'Normal information message' },
  { level: 7, name: 'Debugging', summary: 'Debug-level message' },
];

export function severityNameForLevel(level: number): string | null {
  return SYSLOG_SEVERITIES.find((s) => s.level === level)?.name ?? null;
}

const SEVERITY_ALIASES: Record<string, number> = {
  emergency: 0,
  emergencies: 0,
  emerg: 0,
  alert: 1,
  alerts: 1,
  critical: 2,
  crit: 2,
  error: 3,
  errors: 3,
  err: 3,
  warning: 4,
  warnings: 4,
  warn: 4,
  notification: 5,
  notifications: 5,
  notice: 5,
  notices: 5,
  informational: 6,
  information: 6,
  info: 6,
  debugging: 7,
  debug: 7,
  debugs: 7,
};

/** Accept common spellings of a severity name and return the level and canonical name. */
export function normalizeSeverityName(value: string): { level: number; name: string } | null {
  const key = value.trim().toLowerCase().replace(/\s+/g, ' ');
  const level = SEVERITY_ALIASES[key];
  if (level === undefined) return null;
  return { level, name: SYSLOG_SEVERITIES[level].name };
}

export interface ParsedSyslog {
  timestamp: string | null;
  facility: string;
  severity: number;
  severityName: string;
  mnemonic: string;
  message: string;
}

// %FACILITY-SEVERITY-MNEMONIC: message (severity is one digit, 0-7)
const SYSLOG_PATTERN = /%(?<facility>[A-Za-z0-9_]+)-(?<severity>[0-7])-(?<mnemonic>[A-Za-z0-9_]+):\s*(?<message>[\s\S]*\S)\s*$/;

export function parseSyslogLine(input: string): ParsedSyslog | null {
  const line = input.trim();
  if (line === '') return null;
  const match = SYSLOG_PATTERN.exec(line);
  if (!match || !match.groups) return null;
  const severity = Number(match.groups.severity);
  const severityName = severityNameForLevel(severity);
  if (severityName === null) return null;
  let timestamp: string | null = null;
  if (match.index > 0) {
    const before = line
      .slice(0, match.index)
      .trim()
      .replace(/:\s*$/, '')
      .trim();
    if (before.length > 0) timestamp = before;
  }
  return {
    timestamp,
    facility: match.groups.facility.toUpperCase(),
    severity,
    severityName,
    mnemonic: match.groups.mnemonic.toUpperCase(),
    message: match.groups.message.replace(/\s+/g, ' ').trim(),
  };
}

export function normalizeMessageText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export type SyslogFieldId = 'facility' | 'severity' | 'severityName' | 'mnemonic' | 'message';

export interface SyslogPartResult {
  id: SyslogFieldId;
  label: string;
  userAnswer: string;
  correctAnswer: string;
  correct: boolean;
}

export interface SyslogGrade {
  correct: boolean;
  parsed: ParsedSyslog;
  parts: SyslogPartResult[];
}

export const SYSLOG_FIELD_LABELS: Record<SyslogFieldId, string> = {
  facility: 'Facility',
  severity: 'Severity level (0-7)',
  severityName: 'Severity name',
  mnemonic: 'Mnemonic',
  message: 'Message',
};

/** Grade the five parsed fields of one syslog line. The expected values come from the parser. */
export function gradeSyslogLine(line: string, response: Partial<Record<SyslogFieldId, string>>): SyslogGrade | null {
  const parsed = parseSyslogLine(line);
  if (!parsed) return null;
  const facility = (response.facility ?? '').trim().toUpperCase();
  const severityRaw = (response.severity ?? '').trim();
  const severityNumber = /^\d+$/.test(severityRaw) ? Number(severityRaw) : null;
  const nameAnswer = (response.severityName ?? '').trim();
  const nameNorm = normalizeSeverityName(nameAnswer);
  const mnemonic = (response.mnemonic ?? '').trim().toUpperCase();
  const messageAnswer = (response.message ?? '').trim();
  const messageNorm = normalizeMessageText(messageAnswer);

  const parts: SyslogPartResult[] = [
    {
      id: 'facility',
      label: SYSLOG_FIELD_LABELS.facility,
      userAnswer: facility,
      correctAnswer: parsed.facility,
      correct: facility === parsed.facility,
    },
    {
      id: 'severity',
      label: SYSLOG_FIELD_LABELS.severity,
      userAnswer: severityRaw,
      correctAnswer: String(parsed.severity),
      correct: severityNumber === parsed.severity,
    },
    {
      id: 'severityName',
      label: SYSLOG_FIELD_LABELS.severityName,
      userAnswer: nameAnswer,
      correctAnswer: parsed.severityName,
      correct: nameNorm !== null && nameNorm.level === parsed.severity,
    },
    {
      id: 'mnemonic',
      label: SYSLOG_FIELD_LABELS.mnemonic,
      userAnswer: mnemonic,
      correctAnswer: parsed.mnemonic,
      correct: mnemonic === parsed.mnemonic,
    },
    {
      id: 'message',
      label: SYSLOG_FIELD_LABELS.message,
      userAnswer: messageAnswer,
      correctAnswer: parsed.message,
      correct: messageNorm.length > 0 && messageNorm === normalizeMessageText(parsed.message),
    },
  ];
  return { correct: parts.every((p) => p.correct), parsed, parts };
}
