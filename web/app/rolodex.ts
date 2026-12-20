import type { IdeaCard, IdeaDeck } from '../../src/shared/api';
import { wordsOf } from './regulations/search';

export const SET_ASIDE_TAB = 'Set aside';

export interface RolodexTab {
  theme: string;
  cards: number;
}

export function cardsBehind(deck: IdeaDeck, theme: string): IdeaCard[] {
  if (theme === SET_ASIDE_TAB) return deck.cards.filter((card) => card.setAside);
  return deck.cards.filter((card) => !card.setAside && card.theme === theme);
}

export function tabsOf(deck: IdeaDeck): RolodexTab[] {
  const tabs = deck.themes.map((theme) => ({ theme, cards: cardsBehind(deck, theme).length }));
  const setAside = cardsBehind(deck, SET_ASIDE_TAB).length;
  return setAside === 0 ? tabs : [...tabs, { theme: SET_ASIDE_TAB, cards: setAside }];
}

export function turn(index: number, cards: number, by: number): number {
  return cards === 0 ? 0 : (((index + by) % cards) + cards) % cards;
}

export function anotherCard(index: number, cards: number, random: number): number {
  if (cards <= 1) return 0;
  return turn(index, cards, 1 + Math.min(cards - 2, Math.floor(random * (cards - 1))));
}

export function ideasOnHand(deck: IdeaDeck): number {
  return deck.cards.filter((card) => !card.setAside).length;
}

export function searchCards(deck: IdeaDeck, query: string): IdeaCard[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  return deck.cards.filter((card) => {
    const text = [card.title, card.idea, card.basis, card.rule, card.theme].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function placeOf(deck: IdeaDeck, card: IdeaCard): { theme: string; index: number } {
  const theme = card.setAside ? SET_ASIDE_TAB : card.theme;
  return { theme, index: cardsBehind(deck, theme).findIndex((candidate) => candidate.id === card.id) };
}
