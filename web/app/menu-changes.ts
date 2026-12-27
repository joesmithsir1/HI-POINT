import type { MenuChange, MenuChangeKind, MenuChanges, MenuFit } from '../../src/shared/api';
import { bulkOff } from './menu-fit';

export type ChangeGroup = 'lower' | 'higher' | 'sale-started' | 'sale-changed' | 'sale-ended' | 'new' | 'gone';

export const CHANGE_GROUPS: Array<{ id: ChangeGroup; label: string; kinds: MenuChangeKind[] }> = [
  { id: 'lower', label: 'Lower list price', kinds: ['lower'] },
  { id: 'higher', label: 'Higher list price', kinds: ['higher'] },
  { id: 'sale-started', label: 'New sale price', kinds: ['sale-started'] },
  { id: 'sale-changed', label: 'Sale price changed', kinds: ['sale-changed'] },
  { id: 'sale-ended', label: 'Sale price ended', kinds: ['sale-ended'] },
  { id: 'new', label: 'New on the menu', kinds: ['new', 'back'] },
  { id: 'gone', label: 'Off the menu', kinds: ['gone'] },
];

export const ALL_STORES = 'all';

const kindsOf = (group: ChangeGroup): MenuChangeKind[] => CHANGE_GROUPS.find((each) => each.id === group)!.kinds;

export function changeCount(report: MenuChanges, group: ChangeGroup, store: string, alsoHere: boolean): number {
  return report.stores
    .filter((each) => (store === ALL_STORES ? !each.isHiPointe : each.store === store))
    .flatMap((each) => each.counts)
    .filter((row) => kindsOf(group).includes(row.kind))
    .reduce((sum, row) => sum + (alsoHere ? row.alsoHere : row.products), 0);
}

export function changesShown(report: MenuChanges, group: ChangeGroup, store: string, alsoHere: boolean): MenuChange[] {
  const ours = report.stores.find((each) => each.isHiPointe)?.store;
  return report.changes.filter((row) => kindsOf(group).includes(row.kind) && (store === ALL_STORES ? row.store !== ours : row.store === store) && (!alsoHere || row.hiPointeListPrice !== null));
}

export const totalChanges = (report: MenuChanges, alsoHere: boolean): number => CHANGE_GROUPS.reduce((sum, group) => sum + changeCount(report, group.id, ALL_STORES, alsoHere), 0);

export function firstGroup(report: MenuChanges, store: string, alsoHere: boolean): ChangeGroup {
  return CHANGE_GROUPS.find((group) => changeCount(report, group.id, store, alsoHere) > 0)?.id ?? 'lower';
}

const LINES = 3;

export interface ChangeAnswer {
  text: string;
  cuts: MenuChange[];
}

export const paidHere = (row: MenuChange, bulk: MenuFit['bulk']): number => row.hiPointeListPrice! * (1 - bulkOff(bulk, row.formWeight));

export function changeAnswer(report: MenuChanges, bulk: MenuFit['bulk']): ChangeAnswer {
  const cuts = changesShown(report, 'lower', ALL_STORES, true)
    .filter((row) => row.now! < paidHere(row, bulk))
    .sort((a, b) => paidHere(b, bulk) - b.now! - (paidHere(a, bulk) - a.now!) || a.id - b.id);
  const seen = new Set<string>();
  const key = (row: MenuChange): string => [row.store, row.brand, row.category].join('|');
  return {
    text: cuts.length === 0 ? 'No new price cut nearby is below Hi-Pointe’s price.' : `${cuts.length} new price ${cuts.length === 1 ? 'cut' : 'cuts'} nearby ${cuts.length === 1 ? 'is' : 'are'} below Hi-Pointe’s price.`,
    cuts: cuts.filter((row) => !seen.has(key(row)) && seen.add(key(row))).slice(0, LINES),
  };
}
