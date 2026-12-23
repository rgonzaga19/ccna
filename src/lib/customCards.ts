import { create } from 'zustand';
import { db } from './db';
import type { Flashcard } from './schemas';

interface CustomCardsState {
  loaded: boolean;
  cards: Flashcard[];
  load: () => Promise<void>;
  addCards: (cards: Flashcard[]) => Promise<void>;
  removeCard: (id: string) => Promise<void>;
}

let loadPromise: Promise<void> | null = null;

export const useCustomCards = create<CustomCardsState>()((set, get) => ({
  loaded: false,
  cards: [],
  load: () => {
    if (get().loaded) return Promise.resolve();
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        const cards = await db.customCards.toArray();
        cards.sort((a, b) => a.topicId.localeCompare(b.topicId, undefined, { numeric: true }) || a.id.localeCompare(b.id));
        set({ cards, loaded: true });
      } catch {
        set({ loaded: true });
      }
    })();
    return loadPromise;
  },
  addCards: async (cards) => {
    if (cards.length === 0) return;
    await db.customCards.bulkPut(cards);
    set((s) => {
      const byId = new Map(s.cards.map((c) => [c.id, c]));
      for (const card of cards) byId.set(card.id, card);
      const merged = [...byId.values()].sort(
        (a, b) => a.topicId.localeCompare(b.topicId, undefined, { numeric: true }) || a.id.localeCompare(b.id),
      );
      return { cards: merged };
    });
  },
  removeCard: async (id) => {
    await db.customCards.delete(id);
    await db.progress.delete(`flashcard:${id}`);
    set((s) => ({ cards: s.cards.filter((c) => c.id !== id) }));
  },
}));
