import { describe, expect, it } from 'vitest';
import { nextIndex, previousIndex, progress } from '../web/app/cycle';
import { AI_SECTION, COMPETITOR_VIEWS, generalViews, MAIN_SECTIONS, MARKET_GROUP, matchRoute, REFERENCE_GROUPS, REFERENCE_SECTIONS, SECTIONS, sectionTitle, storeNameParts, storeViews, viewPath } from '../web/app/sections';

describe('sections', () => {
  it('are in the agreed order: three on the left, the customers and market group under them, then the reference pages in three groups', () => {
    expect(MAIN_SECTIONS.map((section) => section.label)).toEqual(['Home', 'Hi-Pointe', 'Competitors']);
    expect(REFERENCE_GROUPS.map((group) => [group.title, group.sections.map((section) => section.label)])).toEqual([
      ['St. Louis', ['St. Louis events', 'Cannabis companies']],
      ['Rules', ['Missouri regulations']],
      ['Groups and offices', ['Organizations', 'Government offices']],
    ]);
    expect([MARKET_GROUP.title, MARKET_GROUP.sections.map((section) => section.label)]).toEqual(['Customers and market', ['Best targets', 'St. Louis map', 'Customer groups', 'Local demographics', 'Missouri market data']]);
    expect(SECTIONS).toEqual([...MAIN_SECTIONS, ...MARKET_GROUP.sections, ...REFERENCE_SECTIONS, AI_SECTION]);
    expect(AI_SECTION).toEqual({ id: 'ai-chat', path: '/ai-chat', label: 'AI chat', tile: 'Ask AI' });
    expect(matchRoute('/ai-chat')).toMatchObject({ kind: 'section', section: AI_SECTION });
    expect(new Set(SECTIONS.map((section) => section.id)).size).toBe(14);
    expect(new Set(SECTIONS.map((section) => section.path)).size).toBe(14);
  });

  it('gives a reference page its full name as the page title where the button name is shorter', () => {
    const title = (id: string): string => sectionTitle(SECTIONS.find((section) => section.id === id)!);
    expect(title('organizations')).toBe('Business and community organizations');
    expect(title('government-offices')).toBe('Government offices and authorities');
    expect(title('st-louis-cannabis-companies')).toBe('St. Louis cannabis companies');
    expect(title('st-louis-events')).toBe('St. Louis events');
    expect(title('home')).toBe('Home');
  });

  it('opens each of the four new reference pages at its own address', () => {
    for (const [path, id] of [
      ['/st-louis-events', 'st-louis-events'],
      ['/st-louis-cannabis-companies', 'st-louis-cannabis-companies'],
      ['/organizations', 'organizations'],
      ['/government-offices/', 'government-offices'],
    ] as const) {
      const route = matchRoute(path);
      expect(route.kind === 'section' ? [route.section.id, route.view, route.trail] : route.kind).toEqual([id, null, []]);
    }
  });

  it('list the competitor views in the agreed order, nearest competitor first', () => {
    expect(COMPETITOR_VIEWS.map((view) => view.label)).toEqual([
      'Overview',
      'Head to head',
      'Edibles by THC',
      'CODES (Hampton Avenue)',
      'Root 66 (Dogtown)',
      'SWADE (Delmar)',
      'Kind Goods (Hampton Avenue)',
      'Good Day Farm (Clayton)',
      'Key Missouri (Richmond Heights)',
      'Good Day Farm (Central West End)',
      'Reviews',
      'St. Louis market',
    ]);
  });

  it('split the competitor views into the four about all the stores and the seven stores themselves, nearest first', () => {
    expect(generalViews().map((view) => view.label)).toEqual(['Overview', 'Head to head', 'Edibles by THC', 'Reviews', 'St. Louis market']);
    expect(storeViews().map((view) => view.label)).toEqual([
      'CODES (Hampton Avenue)',
      'Root 66 (Dogtown)',
      'SWADE (Delmar)',
      'Kind Goods (Hampton Avenue)',
      'Good Day Farm (Clayton)',
      'Key Missouri (Richmond Heights)',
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
    expect(matchRoute('/organizations/extra')).toEqual({ kind: 'not-found' });
    expect(matchRoute('/reference')).toEqual({ kind: 'not-found' });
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
