import { LIMITS, SEARCH_KINDS, type SearchHit, type SearchKind } from '../../src/shared/api';
import { isIsoDate } from '../../src/shared/dates';
import { longDate } from './dates';
import { PLANS_PATH } from './plans';

export const KIND_TITLES: Record<SearchKind, string> = {
  project: 'Projects and events',
  scenario: 'Scenarios',
  pin: 'Pinned items and links',
  list: 'Lists',
  contact: 'Contacts',
  idea: 'Ideas',
  picture: 'Pictures',
  todo: 'To-dos',
  reminder: 'Reminders',
  event: 'Schedule',
  journal: 'Journal',
};

export function cleanQuery(typed: string): string {
  return typed.replace(/\s+/g, ' ').trim().slice(0, LIMITS.searchText);
}

export function canSearch(query: string): boolean {
  return query.length >= LIMITS.searchMinimum;
}

export interface SearchGroup {
  kind: SearchKind;
  title: string;
  hits: SearchHit[];
  capped: boolean;
}

export function groupHits(hits: SearchHit[], capped: SearchKind[]): SearchGroup[] {
  return SEARCH_KINDS.map((kind) => ({ kind, title: KIND_TITLES[kind], hits: hits.filter((hit) => hit.kind === kind), capped: capped.includes(kind) })).filter((group) => group.hits.length > 0);
}

export function countText(group: SearchGroup): string {
  return group.capped ? `${group.hits.length}+` : String(group.hits.length);
}

export function allText(groups: SearchGroup[]): string {
  return `${groups.reduce((sum, group) => sum + group.hits.length, 0)}${groups.some((group) => group.capped) ? '+' : ''}`;
}

export function totalText(groups: SearchGroup[]): string {
  const total = groups.reduce((sum, group) => sum + group.hits.length, 0);
  if (total === 0) return 'Nothing found.';
  const more = groups.some((group) => group.capped);
  return `${total}${more ? '+' : ''} ${total === 1 && !more ? 'match' : 'matches'} in ${groups.length} ${groups.length === 1 ? 'part' : 'parts'} of the workspace`;
}

export function whereText(hit: SearchHit): string {
  return isIsoDate(hit.where) ? longDate(hit.where) : hit.where;
}

export type OpenWay = 'page' | 'section' | 'site' | 'web';

export function openWay(hit: SearchHit): OpenWay {
  if (hit.open.startsWith('#')) return 'section';
  if (hit.open.startsWith('https://')) return 'web';
  return hit.kind === 'project' || hit.open === PLANS_PATH ? 'page' : 'site';
}

export interface Piece {
  text: string;
  match: boolean;
}

export function marked(text: string, query: string): Piece[] {
  if (query === '') return [{ text, match: false }];
  const pieces: Piece[] = [];
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) pieces.push({ text: text.slice(from, at), match: false });
    pieces.push({ text: text.slice(at, at + needle.length), match: true });
    from = at + needle.length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from), match: false });
  return pieces;
}
