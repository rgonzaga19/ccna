import { flashcardSchema, type Blueprint, type Flashcard } from './schemas';
import domain2Raw from '../data/content/flashcards/domain2.json';
import domain3Raw from '../data/content/flashcards/domain3.json';
import domain4Raw from '../data/content/flashcards/domain4.json';

export function parseCards(raw: unknown[]): Flashcard[] {
  return raw.map((item, i) => {
    const parsed = flashcardSchema.safeParse(item);
    if (!parsed.success) {
      throw new Error(`Invalid flashcard at index ${i}: ${parsed.error.message}`);
    }
    return parsed.data;
  });
}

export const builtinFlashcards: Flashcard[] = parseCards([
  ...(domain2Raw as unknown[]),
  ...(domain3Raw as unknown[]),
  ...(domain4Raw as unknown[]),
]);

export const CLOZE_MARKER = /\{\{c\d+::(.*?)\}\}/g;

export function hasCloze(front: string): boolean {
  return /\{\{c\d+::/.test(front);
}

export interface ClozePart {
  text: string;
  blank: boolean;
}

/** Splits a cloze front into text parts and hidden answers. */
export function clozeParts(front: string): ClozePart[] {
  const parts: ClozePart[] = [];
  const re = new RegExp(CLOZE_MARKER.source, 'g');
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(front)) !== null) {
    if (match.index > last) parts.push({ text: front.slice(last, match.index), blank: false });
    parts.push({ text: match[1], blank: true });
    last = re.lastIndex;
  }
  if (last < front.length) parts.push({ text: front.slice(last), blank: false });
  return parts;
}

export function allTags(cards: Flashcard[]): string[] {
  const set = new Set<string>();
  for (const card of cards) for (const tag of card.tags) set.add(tag);
  return [...set].sort();
}

/** Topic title for a card's topic ID (handles top-level topics and subtopics). */
export function cardTopicTitle(bp: Blueprint, topicId: string): string {
  const exact = bp.topics.find((t) => t.id === topicId);
  if (exact) return exact.title;
  const prefix = topicId.split('.').slice(0, 2).join('.');
  const topic = bp.topics.find((t) => t.id === prefix);
  if (!topic) return `Topic ${topicId}`;
  const sub = topic.subtopics?.find((s) => s.id === topicId);
  return sub ? `${topic.title} - ${sub.title}` : topic.title;
}

export function cardTypeLabel(type: Flashcard['type']): string {
  if (type === 'cloze') return 'Cloze';
  if (type === 'command') return 'Command to purpose';
  return 'Basic';
}
