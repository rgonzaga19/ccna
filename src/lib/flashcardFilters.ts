import type { Flashcard } from './schemas';
import type { QueueProgress } from './flashcardQueue';
import { isLeech } from './sm2';

export interface CardFilters {
  /** Domain prefix like "4" (domain 4.0). Empty means all domains. */
  domain: string;
  /** Topic ID like "4.1" (matches subtopics too). Empty means all topics. */
  topic: string;
  tag: string;
  leeches: boolean;
  bookmarked: boolean;
}

export const emptyFilters: CardFilters = {
  domain: '',
  topic: '',
  tag: '',
  leeches: false,
  bookmarked: false,
};

export function filterCards(
  cards: Flashcard[],
  progress: Record<string, QueueProgress & { bookmarked?: boolean; lapses?: number } | undefined>,
  filters: CardFilters,
): Flashcard[] {
  return cards.filter((card) => {
    if (filters.domain && card.topicId.split('.')[0] !== filters.domain) return false;
    if (filters.topic && card.topicId !== filters.topic && !card.topicId.startsWith(`${filters.topic}.`)) {
      return false;
    }
    if (filters.tag && !card.tags.includes(filters.tag)) return false;
    if (filters.leeches && !isLeech(progress[card.id])) return false;
    if (filters.bookmarked && progress[card.id]?.bookmarked !== true) return false;
    return true;
  });
}

export function filtersToQuery(filters: CardFilters): string {
  const q = new URLSearchParams();
  if (filters.domain) q.set('domain', filters.domain);
  if (filters.topic) q.set('topic', filters.topic);
  if (filters.tag) q.set('tag', filters.tag);
  if (filters.leeches) q.set('leeches', '1');
  if (filters.bookmarked) q.set('bookmarked', '1');
  return q.toString();
}

export function filtersFromQuery(q: URLSearchParams): CardFilters {
  return {
    domain: q.get('domain') ?? '',
    topic: q.get('topic') ?? '',
    tag: q.get('tag') ?? '',
    leeches: q.get('leeches') === '1',
    bookmarked: q.get('bookmarked') === '1',
  };
}

export function hasActiveFilters(filters: CardFilters): boolean {
  return !!(filters.domain || filters.topic || filters.tag || filters.leeches || filters.bookmarked);
}
