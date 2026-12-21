import type { CompanyChapter, CompanyItem } from '../../src/shared/api';
import { longDate } from './dates';
import type { Grid } from './export/table';

function cells(item: CompanyItem, timeline: boolean): string[] {
  const first = timeline ? [item.happenedOn === '' ? '' : longDate(item.happenedOn), item.label] : [item.label];
  return [...first, item.value, item.detail, item.source];
}

export function chapterGrid(chapter: CompanyChapter): Grid {
  const timeline = chapter.kind === 'timeline';
  return {
    headers: timeline ? ['Date', 'Event', 'What happened', 'Detail', 'Source'] : ['Fact', 'Value', 'Detail', 'Source'],
    rows: chapter.items.map((item) => cells(item, timeline)),
  };
}

export function companyGrid(chapters: CompanyChapter[]): Grid {
  return {
    headers: ['Chapter', 'Date', 'Fact or event', 'Value', 'Detail', 'Source'],
    rows: chapters.flatMap((chapter) => chapter.items.map((item) => [chapter.title, item.happenedOn === '' ? '' : longDate(item.happenedOn), item.label, item.value, item.detail, item.source])),
  };
}
