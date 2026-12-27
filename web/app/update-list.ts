import type { UpdatePart, Updates } from '../../src/shared/api';
import { longDate } from '../../src/shared/dates';
import { centralDateTime } from '../shared/central-time';

export function partText(part: UpdatePart): string {
  if (part.lastAt !== null) return `${centralDateTime(part.lastAt)}${part.triedAt !== null && part.triedAt > part.lastAt && part.late ? '. Tries since then did not work' : part.late && part.loadedOn !== null ? `. No newer menu than ${longDate(part.loadedOn)}` : ''}`;
  if (part.triedAt !== null) return `${part.loadedOn === null ? '' : `${longDate(part.loadedOn)}. `}The last try did not work: ${centralDateTime(part.triedAt)}`;
  return part.loadedOn === null ? 'Waiting for the first update' : longDate(part.loadedOn);
}

export function handText(basis: string, on: string): string {
  return `${basis} ${on.length === 7 ? longDate(`${on}-01`).replace(/ \d+,/, '') : longDate(on)}`;
}

export function lateText({ groups }: Updates): string {
  const parts = groups.flatMap((group) => group.parts);
  const late = parts.filter((part) => part.late);
  if (late.length > 0) return `${late.length} of ${parts.length} parts that update themselves ${late.length === 1 ? 'is' : 'are'} more than two days behind or could not be read.`;
  const waiting = parts.filter((part) => part.triedAt === null).length;
  return waiting > 0 ? `${parts.length - waiting} of ${parts.length} parts that update themselves are current. ${waiting} ${waiting === 1 ? 'is' : 'are'} waiting for the first update.` : `All ${parts.length} parts that update themselves are current.`;
}
