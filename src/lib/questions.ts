import { questionSchema, type Blueprint, type Question } from './schemas';
import q11 from '../data/content/questions/1-1.json';
import q12 from '../data/content/questions/1-2.json';
import q13 from '../data/content/questions/1-3.json';
import q14 from '../data/content/questions/1-4.json';
import q15 from '../data/content/questions/1-5.json';
import q16 from '../data/content/questions/1-6.json';
import q17 from '../data/content/questions/1-7.json';
import q21 from '../data/content/questions/2-1.json';
import q22 from '../data/content/questions/2-2.json';
import q23 from '../data/content/questions/2-3.json';
import q24 from '../data/content/questions/2-4.json';
import q25 from '../data/content/questions/2-5.json';
import q31 from '../data/content/questions/3-1.json';
import q32 from '../data/content/questions/3-2.json';
import q33 from '../data/content/questions/3-3.json';
import q34 from '../data/content/questions/3-4.json';

const rawQuestions: unknown[] = [
  ...(q11 as unknown[]),
  ...(q12 as unknown[]),
  ...(q13 as unknown[]),
  ...(q14 as unknown[]),
  ...(q15 as unknown[]),
  ...(q16 as unknown[]),
  ...(q17 as unknown[]),
  ...(q21 as unknown[]),
  ...(q22 as unknown[]),
  ...(q23 as unknown[]),
  ...(q24 as unknown[]),
  ...(q25 as unknown[]),
  ...(q31 as unknown[]),
  ...(q32 as unknown[]),
  ...(q33 as unknown[]),
  ...(q34 as unknown[]),
];

function parseQuestions(raw: unknown[]): Question[] {
  return raw.map((item, i) => {
    const parsed = questionSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      throw new Error(`Invalid question (${label}): ${parsed.error.message}`);
    }
    return parsed.data;
  });
}

export const builtinQuestions: Question[] = parseQuestions(rawQuestions);

export function questionsForTopic(topicId: string, questions: Question[] = builtinQuestions): Question[] {
  return questions.filter((q) => q.topicId === topicId);
}

export function questionsForDomain(domainId: string, questions: Question[] = builtinQuestions): Question[] {
  return questions.filter((q) => q.topicId.split('.')[0] === domainId);
}

export const QUESTION_TYPE_LABELS: Record<Question['type'], string> = {
  single: 'Single choice',
  multi: 'Multiple choice',
  dragdrop: 'Drag and drop',
  fillblank: 'Fill in the blank',
  exhibit: 'Exhibit',
  'cli-sim': 'CLI simulation',
};

export function questionTypeLabel(type: Question['type']): string {
  return QUESTION_TYPE_LABELS[type] ?? type;
}

/** Topic title for a question's topic ID, or "Topic X.Y" if the blueprint has no match. */
export function questionTopicTitle(bp: Blueprint, topicId: string): string {
  const topic = bp.topics.find((t) => t.id === topicId);
  if (topic) return topic.title;
  const prefix = topicId.split('.').slice(0, 2).join('.');
  const parent = bp.topics.find((t) => t.id === prefix);
  if (!parent) return `Topic ${topicId}`;
  const sub = parent.subtopics?.find((s) => s.id === topicId);
  return sub ? `${parent.title} - ${sub.title}` : parent.title;
}
