import { PICTURE_PATH, pictureIdOf, type Project, type ProjectSpot, type ProjectThing } from '../../src/shared/api';
import { isFilled, MIDDLE, thingsOn } from '../../src/shared/project-space';
import { budgetTotals } from './planning';
import { priceText } from './outside';

export interface SpotPlace {
  x: number;
  y: number;
}

export const ROW_HEIGHT = 176;
const EDGE = 11;
const BOW = 7;

export function spotPlaces(count: number): SpotPlace[] {
  const left = Math.ceil(count / 2);
  const side = (rows: number, right: boolean): SpotPlace[] =>
    Array.from({ length: rows }, (_row, index) => {
      const y = ((index + 0.5) / rows) * 100;
      const inward = EDGE + BOW * ((y - 50) / 50) ** 2;
      return { x: right ? 100 - inward : inward, y };
    });
  return [...side(left, false), ...side(count - left, true)];
}

export function ringPlace(index: number, count: number): number {
  const left = Math.ceil(count / 2);
  return index < left ? count - 1 - index : index - left;
}

export const spaceHeight = (count: number): number => Math.max(3, Math.ceil(count / 2)) * ROW_HEIGHT;

export function ringArc(index: number, count: number, radius: number): string {
  const gap = count === 1 ? 0 : 0.09;
  const from = (index / count) * 2 * Math.PI - Math.PI / 2 + gap / 2;
  const to = ((index + 1) / count) * 2 * Math.PI - Math.PI / 2 - gap / 2 - (count === 1 ? 0.001 : 0);
  const at = (angle: number): string => `${(100 + radius * Math.cos(angle)).toFixed(2)} ${(100 + radius * Math.sin(angle)).toFixed(2)}`;
  return `M ${at(from)} A ${radius} ${radius} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to)}`;
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter((word) => word !== '' && word.toLowerCase() !== 'and' && word.toLowerCase() !== 'the');
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase();
}

export const pictureOfThing = (thing: ProjectThing): string | null => {
  const id = thing.kind === 'picture' ? pictureIdOf(thing.refKey) : null;
  return id === null ? null : PICTURE_PATH(id);
};

export const middlePicture = (project: Project): ProjectThing | null => thingsOn(project, MIDDLE)[0] ?? null;

export interface SpotFace {
  key: string;
  label: string;
  picture: string | null;
  initials: string;
}

export interface SpotLook {
  filled: boolean;
  cover: string | null;
  faces: SpotFace[];
  words: string[];
  more: number;
}

const WORDS_SHOWN = 2;
const FACES_SHOWN = 4;

export function spotLook(project: Project, spot: ProjectSpot): SpotLook {
  const things = thingsOn(project, spot.spot);
  const pictures = things.flatMap((thing) => pictureOfThing(thing) ?? []);
  const people = spot.kind === 'who' ? project.partners.map((partner): SpotFace => ({ key: `partner:${partner.id}`, label: partner.name, picture: null, initials: initials(partner.name) })) : [];
  const totals = spot.kind === 'cost' ? budgetTotals(project) : null;
  const spent = totals === null ? 0 : totals.paidCents + totals.owedCents;
  const words = [
    ...(spot.kind === 'do' ? project.ideaList.filter((idea) => idea.status === 'kept').map((idea) => idea.text) : []),
    ...(totals === null ? [] : spent > 0 ? [priceText(spent)] : totals.budgetCents !== null ? [`${priceText(totals.budgetCents)} to spend`] : []),
    ...things.filter((thing) => thing.kind !== 'picture').map((thing) => thing.title),
  ];
  const shown = words.slice(0, WORDS_SHOWN);
  return {
    filled: isFilled(project, spot),
    cover: pictures[0] ?? null,
    faces: people.slice(0, FACES_SHOWN),
    words: shown,
    more: words.length - shown.length + Math.max(0, people.length - FACES_SHOWN) + Math.max(0, pictures.length - 1),
  };
}

export interface LooseThing {
  key: string;
  title: string;
  detail: string;
  picture: string | null;
  thing: ProjectThing | null;
  itemKey: string;
  removes: string;
}

export function notPlaced(project: Project): LooseThing[] {
  const placed = new Set(project.things.filter((thing) => thing.kind === 'material' && thing.spot !== null).map((thing) => thing.refKey));
  const rows = new Map(project.things.filter((thing) => thing.kind === 'material').map((thing) => [thing.refKey, thing]));
  return [
    ...project.things
      .filter((thing) => thing.spot === null && thing.kind !== 'material')
      .map((thing): LooseThing => ({ key: `thing:${thing.id}`, title: thing.title, detail: thing.detail, picture: pictureOfThing(thing), thing, itemKey: '', removes: `/things/${thing.id}` })),
    ...project.materialList
      .filter((material) => !placed.has(material.itemKey) && !material.itemKey.startsWith('shape:'))
      .map((material): LooseThing => ({ key: `material:${material.id}`, title: material.title, detail: material.detail, picture: null, thing: rows.get(material.itemKey) ?? null, itemKey: material.itemKey, removes: `/materials/${material.id}` })),
  ].reverse();
}
