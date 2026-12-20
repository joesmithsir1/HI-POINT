import { describe, expect, it } from 'vitest';
import { nextIndex, previousIndex, progress } from '../web/app/cycle';
import { COMPETITOR_VIEWS, generalViews, matchRoute, SECTIONS, storeNameParts, storeViews, viewPath } from '../web/app/sections';

describe('sections', () => {
  it('are in the agreed order', () => {
    expect(SECTIONS.map((section) => section.label)).toEqual([
      'Home',
      'Hi-Pointe',
      'Competitors',
      'Local demographics',
      'Missouri market data',
      'Missouri regulations',
    ]);
  });

  it('list the competitor views in the agreed order, nearest competitor first', () => {
    expect(COMPETITOR_VIEWS.map((view) => view.label)).toEqual([
      'Overview',
      'Head to head',
      'CODES (Hampton Avenue)',
      'Key Missouri (Richmond Heights)',
      'Kind Goods (Hampton Avenue)',
      'Good Day Farm (Clayton)',
      'Good Day Farm (Central West End)',
      'Reviews',
      'St. Louis market',
    ]);
  });

  it('split the competitor views into the four about all five stores and the five stores themselves, nearest first', () => {
    expect(generalViews().map((view) => view.label)).toEqual(['Overview', 'Head to head', 'Reviews', 'St. Louis market']);
    expect(storeViews().map((view) => view.label)).toEqual([
      'CODES (Hampton Avenue)',
      'Key Missouri (Richmond Heights)',
      'Kind Goods (Hampton Avenue)',
      'Good Day Farm (Clayton)',
      'Good Day Farm (Central West End)',
    ]);
    expect([...generalViews(), ...storeViews()].map((view) => view.id).sort()).toEqual(COMPETITOR_VIEWS.map((view) => view.id).sort());
    expect(storeNameParts('Good Day Farm (Central West End)')).toEqual({ name: 'Good Day Farm', place: 'Central West End' });
    expect(storeNameParts('Luxury Leaf')).toEqual({ name: 'Luxury Leaf', place: '' });
  });

  it('match every section and competitor view address, with or without a trailing slash', () => {
    for (const section of SECTIONS) {
      expect(matchRoute(section.path)).toMatchObject({ kind: 'section', section });
    }
    for (const view of COMPETITOR_VIEWS) {
      expect(matchRoute(viewPath(view))).toMatchObject({ kind: 'section', view });
      expect(matchRoute(`${viewPath(view)}/`)).toMatchObject({ kind: 'section', view });
    }
    expect(matchRoute('/competitors')).toMatchObject({ view: { id: 'overview' } });
    expect(matchRoute('/missouri-regulations')).toMatchObject({ section: { id: 'missouri-regulations' }, trail: [] });
    expect(matchRoute('/missouri-regulations/cultivation')).toMatchObject({ section: { id: 'missouri-regulations' }, view: null, trail: ['cultivation'] });
    expect(matchRoute('/missouri-regulations/advertising-and-marketing/prohibited-content/')).toMatchObject({
      section: { id: 'missouri-regulations' },
      trail: ['advertising-and-marketing', 'prohibited-content'],
    });
    expect(matchRoute('/workspace')).toEqual({ kind: 'workspace' });
    expect(matchRoute('/workspace/projects/12')).toEqual({ kind: 'project', id: 12 });
    expect(matchRoute('/workspace/projects/12/')).toEqual({ kind: 'project', id: 12 });
    expect(matchRoute('/workspace/projects/0')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/workspace/projects/abc')).toEqual({ kind: 'not-found' });
  });

  it('report an unknown address as not found', () => {
    expect(matchRoute('/competitors/nobody')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/elsewhere')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/organizations')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/missouri-regulations/a/b/c')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/missouri-regulations/Not_A_Slug')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/local-demographics/cultivation')).toEqual({ kind: 'not-found' });
  });
});

describe('cycling and progress', () => {
  it('wrap around at both ends', () => {
    expect(nextIndex(51, 52)).toBe(0);
    expect(previousIndex(0, 52)).toBe(51);
    expect(nextIndex(3, 52)).toBe(4);
    expect(nextIndex(0, 0)).toBe(0);
  });

  it('count what is done', () => {
    expect(progress(1, 3)).toEqual({ label: '1 of 3 done', percent: 33 });
    expect(progress(0, 0)).toEqual({ label: '0 of 0 done', percent: 0 });
  });
});
