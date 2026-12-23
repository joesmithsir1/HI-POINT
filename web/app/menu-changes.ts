import type { MenuChange, MenuChangeKind, MenuChanges } from '../../src/shared/api';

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

const some = (count: number, one: string, many: string): string => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

export function changeFinding(report: MenuChanges, money: (amount: number) => string): string {
  const count = (group: ChangeGroup): number => changeCount(report, group, ALL_STORES, false);
  const counted = `Competitors lowered ${some(count('lower'), 'list price', 'list prices')}, raised ${count('higher').toLocaleString('en-US')} and put ${some(count('sale-started'), 'product', 'products')} on sale.`;
  const cut = changesShown(report, 'lower', ALL_STORES, true).sort((a, b) => b.before! - b.now! - (a.before! - a.now!))[0];
  if (cut === undefined) return counted;
  return `${counted} The largest cut on a product Hi-Pointe also carries: ${cut.store}, ${cut.productName}${cut.formWeight === '' ? '' : ` (${cut.formWeight})`}, from ${money(cut.before!)} to ${money(cut.now!)}. Hi-Pointe’s lowest list price is ${money(cut.hiPointeListPrice!)}.`;
}
