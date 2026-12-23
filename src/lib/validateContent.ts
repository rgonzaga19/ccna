import {
  flashcardSchema,
  labSchema,
  lessonSchema,
  questionSchema,
  type Blueprint,
  type Question,
} from './schemas';
import { validTopicIds } from './blueprints';
import { aiItemSchema, type AiItem } from './aiSchemas';
import { parseSyslogLine } from './syslog';

export interface RawContent {
  questions: unknown[];
  flashcards: unknown[];
  lessons: unknown[];
  labs: unknown[];
  /** Domain 5 practice items (prompt selection, assistant review, syslog lines, flash modules, Ansible lab). */
  ai?: unknown[];
}

export interface CoverageRow {
  topicId: string;
  topicTitle: string;
  weight: number;
  questions: number;
  flashcards: number;
  lessons: number;
  labs: number;
  ai: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  coverage: Record<string, CoverageRow[]>;
}

function issueText(error: { path: PropertyKey[]; message: string }): string {
  const path = error.path.length ? error.path.join('.') : '(root)';
  return `${path}: ${error.message}`;
}

function duplicateOptionIds(options: { id: string }[], where: string, label: string): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const o of options) {
    if (seen.has(o.id)) errors.push(`ai (${label}) ${where}: duplicate option id "${o.id}"`);
    seen.add(o.id);
  }
  return errors;
}

/** Cross-field checks that Zod cannot express on its own. */
function aiSemanticErrors(item: AiItem): string[] {
  const errors: string[] = [];
  switch (item.kind) {
    case 'prompt-selection':
      if (!item.options.some((o) => o.id === item.answerId)) {
        errors.push(`ai (${item.id}) prompt-selection: answerId "${item.answerId}" is not an option`);
      }
      errors.push(...duplicateOptionIds(item.options, 'options', item.id));
      break;
    case 'assistant-review':
      if (!item.reasons.some((r) => r.id === item.answerReasonId)) {
        errors.push(`ai (${item.id}) assistant-review: answerReasonId "${item.answerReasonId}" is not a reason`);
      }
      errors.push(...duplicateOptionIds(item.reasons, 'reasons', item.id));
      break;
    case 'syslog-line':
      if (!parseSyslogLine(item.line)) {
        errors.push(
          `ai (${item.id}) syslog-line: line is not in "%FACILITY-SEVERITY-MNEMONIC: message" format`,
        );
      }
      break;
    case 'flash': {
      const cardIds = new Set<string>();
      for (const card of item.cards) {
        if (cardIds.has(card.id)) errors.push(`ai (${item.id}) flash: duplicate card id "${card.id}"`);
        cardIds.add(card.id);
      }
      const checkIds = new Set<string>();
      for (const check of item.checks) {
        if (checkIds.has(check.id)) errors.push(`ai (${item.id}) flash: duplicate check id "${check.id}"`);
        checkIds.add(check.id);
        if (!check.options.some((o) => o.id === check.answerId)) {
          errors.push(`ai (${item.id}) check (${check.id}): answerId "${check.answerId}" is not an option`);
        }
        errors.push(...duplicateOptionIds(check.options, `check (${check.id}) options`, item.id));
      }
      break;
    }
    case 'ansible': {
      const taskIds = new Set<string>();
      for (const task of item.tasks) {
        if (taskIds.has(task.id)) errors.push(`ai (${item.id}) ansible: duplicate task id "${task.id}"`);
        taskIds.add(task.id);
        if (!task.options.some((o) => o.id === task.answerId)) {
          errors.push(`ai (${item.id}) task (${task.id}): answerId "${task.answerId}" is not an option`);
        }
        errors.push(...duplicateOptionIds(task.options, `task (${task.id}) options`, item.id));
      }
      break;
    }
  }
  return errors;
}

export function validateContent(blueprints: Blueprint[], raw: RawContent): ValidationResult {
  const errors: string[] = [];

  const idsPerBlueprint = new Map<string, Set<string>>();
  const allValidIds = new Set<string>();
  for (const bp of blueprints) {
    const ids = validTopicIds(bp);
    idsPerBlueprint.set(bp.version, ids);
    for (const id of ids) allValidIds.add(id);
  }

  const checkTopic = (kind: string, index: number, id: unknown, topicId: string) => {
    if (!allValidIds.has(topicId)) {
      errors.push(`${kind}[${index}] (${String(id)}): unknown topic ID "${topicId}"`);
    }
  };

  // Questions
  const parsedQuestions: Question[] = [];
  raw.questions.forEach((item, i) => {
    const parsed = questionSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      for (const issue of parsed.error.issues) {
        errors.push(`question (${label}) ${issueText(issue)}`);
      }
      return;
    }
    parsedQuestions.push(parsed.data);
    checkTopic('question', i, parsed.data.id, parsed.data.topicId);
  });

  // Duplicate stems
  const seenStems = new Map<string, string>();
  for (const q of parsedQuestions) {
    const key = q.stem.trim().toLowerCase().replace(/\s+/g, ' ');
    const prev = seenStems.get(key);
    if (prev) errors.push(`question (${q.id}): duplicate stem of question (${prev})`);
    else seenStems.set(key, q.id);
  }
  const seenIds = new Set<string>();
  for (const q of parsedQuestions) {
    if (seenIds.has(q.id)) errors.push(`question (${q.id}): duplicate question id`);
    seenIds.add(q.id);
  }

  // Flashcards
  const parsedFlashcards = raw.flashcards.map((item, i) => {
    const parsed = flashcardSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      for (const issue of parsed.error.issues) errors.push(`flashcard (${label}) ${issueText(issue)}`);
      return null;
    }
    checkTopic('flashcard', i, parsed.data.id, parsed.data.topicId);
    return parsed.data;
  });

  // Lessons
  const parsedLessons = raw.lessons.map((item, i) => {
    const parsed = lessonSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      for (const issue of parsed.error.issues) errors.push(`lesson (${label}) ${issueText(issue)}`);
      return null;
    }
    checkTopic('lesson', i, parsed.data.id, parsed.data.topicId);
    return parsed.data;
  });

  // Labs
  const parsedLabs = raw.labs.map((item, i) => {
    const parsed = labSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      for (const issue of parsed.error.issues) errors.push(`lab (${label}) ${issueText(issue)}`);
      return null;
    }
    checkTopic('lab', i, parsed.data.id, parsed.data.topicId);
    return parsed.data;
  });

  // Domain 5 (AI) practice items
  const parsedAi: AiItem[] = [];
  const seenAiIds = new Set<string>();
  (raw.ai ?? []).forEach((item, i) => {
    const parsed = aiItemSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      for (const issue of parsed.error.issues) errors.push(`ai (${label}) ${issueText(issue)}`);
      return;
    }
    checkTopic('ai', i, parsed.data.id, parsed.data.topicId);
    if (seenAiIds.has(parsed.data.id)) errors.push(`ai (${parsed.data.id}): duplicate AI item id`);
    seenAiIds.add(parsed.data.id);
    errors.push(...aiSemanticErrors(parsed.data));
    parsedAi.push(parsed.data);
  });

  // Coverage per topic, per blueprint
  const coverage: Record<string, CoverageRow[]> = {};
  for (const bp of blueprints) {
    const matches = (topicId: string, itemTopicId: string) =>
      itemTopicId === topicId || itemTopicId.startsWith(`${topicId}.`);
    const rows: CoverageRow[] = [];
    for (const domain of bp.domains) {
      const prefix = domain.id.split('.')[0];
      const topics = bp.topics.filter((t) => t.id.split('.')[0] === prefix);
      const weight = topics.length ? domain.weight / topics.length : 0;
      for (const topic of topics) {
        rows.push({
          topicId: topic.id,
          topicTitle: topic.title,
          weight,
          questions: parsedQuestions.filter((x) => matches(topic.id, x.topicId)).length,
          flashcards: parsedFlashcards.filter((x) => x && matches(topic.id, x.topicId)).length,
          lessons: parsedLessons.filter((x) => x && matches(topic.id, x.topicId)).length,
          labs: parsedLabs.filter((x) => x && matches(topic.id, x.topicId)).length,
          ai: parsedAi.filter((x) => matches(topic.id, x.topicId)).length,
        });
      }
    }
    coverage[bp.version] = rows;
  }

  return { ok: errors.length === 0, errors, coverage };
}

export function printCoverage(coverage: Record<string, CoverageRow[]>): string {
  const lines: string[] = [];
  for (const [version, rows] of Object.entries(coverage)) {
    lines.push('');
    lines.push(`Coverage for blueprint ${version} (weight = domain weight / topics in domain)`);
    lines.push(
      `${'topic'.padEnd(8)}${'wt%'.padStart(6)}${'q'.padStart(5)}${'cards'.padStart(7)}${'lessons'.padStart(9)}${'labs'.padStart(6)}${'ai'.padStart(5)}  title`,
    );
    for (const r of rows) {
      lines.push(
        `${r.topicId.padEnd(8)}${r.weight.toFixed(1).padStart(6)}${String(r.questions).padStart(5)}${String(r.flashcards).padStart(7)}${String(r.lessons).padStart(9)}${String(r.labs).padStart(6)}${String(r.ai).padStart(5)}  ${r.topicTitle}`,
      );
    }
    const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
    lines.push(
      `Total: ${rows.length} topics, weight ${totalWeight.toFixed(1)}%, ${rows.reduce((s, r) => s + r.questions, 0)} questions, ${rows.reduce((s, r) => s + r.ai, 0)} AI items`,
    );
  }
  return lines.join('\n');
}
