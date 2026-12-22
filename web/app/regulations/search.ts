import { LIMITS, type RegulationArea, type RegulationRow, type Regulations, type RegulationTopic, type Rule, type RuleBlock, type RuleSummary } from '../../../src/shared/api';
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
  rule: RuleSummary | null;
  missing: boolean;
}

export interface FoundRule {
  rule: Rule;
  whole: boolean;
  blocks: RuleBlock[];
}

export const RULE_TEXT = 'rule-text';

export const CONSTITUTION_PREFIX = 'art-xiv-';

export function isConstitution(number: string): boolean {
  return number.startsWith(CONSTITUTION_PREFIX);
}

export function ruleName(number: string): string {
  return isConstitution(number) ? `Missouri Constitution, Article XIV, Section ${number.slice(CONSTITUTION_PREFIX.length)}` : `19 CSR 100-${number}`;
}

const CITE = /Art\. XIV §(\d+)((?:\.\d+)?(?:\([0-9a-z]+\))*)/g;

export interface CitePiece {
  text: string;
  rule: string | null;
  cite: string;
}

export function citePieces(text: string): CitePiece[] {
  const pieces: CitePiece[] = [];
  let at = 0;
  for (const found of text.matchAll(CITE)) {
    if (found.index > at) pieces.push({ text: text.slice(at, found.index), rule: null, cite: '' });
    pieces.push({ text: found[0], rule: `${CONSTITUTION_PREFIX}${found[1]}`, cite: found[0] });
    at = found.index + found[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), rule: null, cite: '' });
  return pieces;
}

export function blockForCite(blocks: RuleBlock[], cite: string): RuleBlock | null {
  const exact = blocks.find((block) => block.cite === cite);
  if (exact !== undefined) return exact;
  return blocks.filter((block) => block.cite !== '' && cite.startsWith(`${block.cite}(`)).sort((a, b) => b.cite.length - a.cite.length)[0] ?? null;
}

export function rulePath(number: string): string {
  return `${REGULATIONS_PATH}/${RULE_TEXT}/${number.replace('.', '-')}`;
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
  if (trail.length === 0) return { area: null, topic: null, rule: null, missing: false };
  if (trail[0] === RULE_TEXT) {
    const rule = regulations.rules.find((candidate) => rulePath(candidate.number).endsWith(`/${trail[1]}`)) ?? null;
    return { area: null, topic: null, rule, missing: trail.length > 1 && rule === null };
  }
  const area = regulations.areas.find((candidate) => candidate.slug === trail[0]) ?? null;
  if (area === null) return { area: null, topic: null, rule: null, missing: true };
  if (area.topics.length === 1) return { area, topic: area.topics[0]!, rule: null, missing: trail.length > 1 };
  if (trail.length === 1) return { area, topic: null, rule: null, missing: false };
  const topic = area.topics.find((candidate) => candidate.slug === trail[1]) ?? null;
  return { area, topic, rule: null, missing: topic === null };
}

export function citedRules(area: RegulationArea, rules: RuleSummary[]): RuleSummary[] {
  const text = [area.basis, ...area.topics.flatMap((topic) => [topic.basis, ...topic.rows.flatMap((row) => row.cells)])].join('\n');
  const cited = new Set([...(text.match(/(?<![\d.$])1\.\d{3}(?!\d)/g) ?? []), ...citePieces(text).flatMap((piece) => (piece.rule === null ? [] : [piece.rule]))]);
  return rules.filter((rule) => cited.has(rule.number));
}

export function searchRuleText(rules: Rule[], query: string): FoundRule[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  const found: FoundRule[] = [];
  for (const rule of rules) {
    const name = `${ruleName(rule.number)} ${rule.title}`.toLowerCase();
    const whole = words.every((word) => name.includes(word));
    const blocks = rule.blocks.filter((block) => {
      const text = `${block.cite}\n${block.text}`.toLowerCase();
      return block.kind !== 'table' && words.every((word) => text.includes(word));
    });
    if (whole || blocks.length > 0) found.push({ rule, whole, blocks });
  }
  return found;
}

export function foundBlockCount(found: FoundRule[]): number {
  return found.reduce((total, group) => total + group.blocks.length, 0);
}

export function paragraphsText(count: number): string {
  return `${count} ${count === 1 ? 'paragraph' : 'paragraphs'}`;
}

export function neighbors(rules: RuleSummary[], number: string): { previous: RuleSummary | null; next: RuleSummary | null } {
  const index = rules.findIndex((rule) => rule.number === number);
  return { previous: rules[index - 1] ?? null, next: index === -1 ? null : (rules[index + 1] ?? null) };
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
