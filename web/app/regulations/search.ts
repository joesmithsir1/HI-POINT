import { LIMITS, type RegulationArea, type RegulationRow, type Regulations, type RegulationTopic } from '../../../src/shared/api';
import { REGULATIONS_PATH } from '../sections';

export interface Found {
  area: RegulationArea;
  topic: RegulationTopic;
  rows: RegulationRow[];
}

export interface Piece {
  text: string;
  hit: boolean;
}

export interface Located {
  area: RegulationArea | null;
  topic: RegulationTopic | null;
  missing: boolean;
}

export function areaPath(area: RegulationArea): string {
  return `${REGULATIONS_PATH}/${area.slug}`;
}

export function topicPath(area: RegulationArea, topic: RegulationTopic): string {
  return area.topics.length === 1 ? areaPath(area) : `${areaPath(area)}/${topic.slug}`;
}

export function entriesText(count: number): string {
  return `${count} ${count === 1 ? 'entry' : 'entries'}`;
}

export function entryCount(area: RegulationArea): number {
  return area.topics.reduce((total, topic) => total + topic.rows.length, 0);
}

export function areaCountText(area: RegulationArea): string {
  const entries = entriesText(entryCount(area));
  return area.topics.length === 1 ? entries : `${entries} in ${area.topics.length} subcategories`;
}

export function topicTitle(area: RegulationArea, topic: RegulationTopic): string {
  return area.topics.length === 1 ? area.title : `${area.title}: ${topic.title}`;
}

export function located(regulations: Regulations, trail: string[]): Located {
  if (trail.length === 0) return { area: null, topic: null, missing: false };
  const area = regulations.areas.find((candidate) => candidate.slug === trail[0]) ?? null;
  if (area === null) return { area: null, topic: null, missing: true };
  if (area.topics.length === 1) return { area, topic: area.topics[0]!, missing: trail.length > 1 };
  if (trail.length === 1) return { area, topic: null, missing: false };
  const topic = area.topics.find((candidate) => candidate.slug === trail[1]) ?? null;
  return { area, topic, missing: topic === null };
}

export function wordsOf(query: string): string[] {
  return [...new Set(query.slice(0, LIMITS.searchText).toLowerCase().split(/\s+/).filter((word) => word !== ''))];
}

export function searchRegulations(regulations: Regulations, query: string): Found[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  const found: Found[] = [];
  for (const area of regulations.areas) {
    for (const topic of area.topics) {
      const titles = `${area.title}\n${topic.title}`.toLowerCase();
      const rows = topic.rows.filter((row) => {
        const text = `${titles}\n${row.cells.join('\n').toLowerCase()}`;
        return words.every((word) => text.includes(word));
      });
      if (rows.length > 0) found.push({ area, topic, rows });
    }
  }
  return found;
}

export function foundCount(found: Found[]): number {
  return found.reduce((total, group) => total + group.rows.length, 0);
}

export function pieces(text: string, words: string[]): Piece[] {
  if (words.length === 0) return [{ text, hit: false }];
  const pattern = new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text
    .split(pattern)
    .map((part, index) => ({ text: part, hit: index % 2 === 1 }))
    .filter((piece) => piece.text !== '');
}

export function doneCount(topic: RegulationTopic): number {
  return topic.rows.filter((row) => row.doneAt !== null).length;
}

export function pinDetail(topic: RegulationTopic, row: RegulationRow): string {
  return row.cells
    .slice(1)
    .map((cell, index) => `${topic.columns[index + 1]}: ${cell.replace(/\n+/g, ' ')}`)
    .join('\n')
    .slice(0, LIMITS.detail);
}
