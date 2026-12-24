import type { LicenseChange, StateChanges, StateRules } from '../../src/shared/api';
import { longDate } from './dates';

export const KIND_LABELS: Record<LicenseChange['kind'], string> = {
  new: 'New license',
  moved: 'New address',
  renamed: 'New name',
  gone: 'Off the state map',
  back: 'Back on the state map',
};

export function kindLabel(change: LicenseChange): string {
  return change.kind === 'moved' && change.before === '' ? 'Address published' : KIND_LABELS[change.kind];
}

export function changeText(change: LicenseChange): string {
  if (change.kind === 'renamed') return `Was ${change.before}. Now ${change.now}.`;
  if (change.kind === 'moved') return change.before === '' ? `${change.now}.` : `Was ${change.before}. Now ${change.now}.`;
  return change.place === '' ? 'No address published yet.' : `${change.place}.`;
}

export const newRules = (rules: StateRules | null): boolean => rules !== null && rules.siteEffectiveOn !== '' && rules.effectiveOn > rules.siteEffectiveOn;

export function rulesText(rules: StateRules): string {
  if (newRules(rules)) return `The state published rules in effect ${longDate(rules.effectiveOn)}. The rule text on this site is the version in effect ${longDate(rules.siteEffectiveOn)}. Read the state’s version until this site has it.`;
  return `The rule text on this site is the version the state has in effect, dated ${longDate(rules.effectiveOn)}.`;
}

export const isOpen = (text: string): boolean => text !== '' && !/^No (draft|proposed) rules?\b/i.test(text);

export function changeCount(changes: StateChanges): number {
  return changes.documents.filter((document) => document.isNew).length + (newRules(changes.rules) ? 1 : 0);
}
