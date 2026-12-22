import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import type { Demographics, UseRate, ZipArea } from '../src/shared/api';
import { AGE_BANDS, bandRate, consumerFields, NO_CONSUMER_FIELDS, ROUTES } from '../src/shared/consumers';
import { bandUse, consumerShare, findings, MAP_CHOICES, percent, REACHES, ROUTE_FACTS, rounded, topByShare, topZips, totals, within } from '../web/app/demographics/consumers';
import { MEASURES } from '../web/app/demographics/measures';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, type TestSite } from './support/site';

let database: LocalDatabase;
let site: TestSite;
let data: Demographics;
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const rate = (label: string): UseRate => data.useRates.find((candidate) => candidate.label === label)!;
const zipOf = (zip: string): ZipArea => data.zips.find((candidate) => candidate.zip === zip)!;
const near = (value: number | null, expected: number): void => expect(value).toBeCloseTo(expected, 6);

beforeAll(async () => {
  database = await openLocalDatabase();
  await clearTables(database.db);
  site = createSite(database.db);
  await addAccount(database.db, 'gm', 'correct-horse-battery');
  const response = await site.signedIn(sessionToken(await site.signIn('gm', 'correct-horse-battery')), '/api/demographics');
  expect(response.status).toBe(200);
  data = await response.json();
});

afterAll(async () => {
  await database.close();
});

describe('the survey shares of who consumes cannabis and how', () => {
  it('holds the published rows, in the order published, with where they come from', () => {
    expect(data.useRates.map((entry) => entry.kind)).toEqual(['all', ...Array(6).fill('age'), 'sex', 'sex', ...Array(4).fill('education'), ...Array(7).fill('race')]);
    expect(rate('All adults')).toEqual({ kind: 'all', label: 'All adults', currentUse: 15.3, dailyUse: 7.9, smoke: 79.4, eat: 41.6, vape: 30.3, dab: 14.6 });
    expect(rate('18 to 24')).toMatchObject({ currentUse: 25.9, dailyUse: 13.4, smoke: 86.1, eat: 36.5, vape: 44.7, dab: 28.4 });
    expect(rate('25 to 34')).toMatchObject({ currentUse: 24.2, dailyUse: 13.0, smoke: 81.7, eat: 42.2, vape: 36.6, dab: 16.8 });
    expect(rate('35 to 44')).toMatchObject({ currentUse: 19.2, dailyUse: 10.6, smoke: 77.0, eat: 48.3, vape: 30.9, dab: 13.4 });
    expect(rate('45 to 54')).toMatchObject({ currentUse: 12.9, dailyUse: 6.6, smoke: 76.0, eat: 46.4, vape: 23.4, dab: 11.2 });
    expect(rate('55 to 64')).toMatchObject({ currentUse: 11.3, dailyUse: 5.5, smoke: 79.8, eat: 34.6, vape: 16.4, dab: 4.6 });
    expect(rate('65 and older')).toMatchObject({ currentUse: 6.2, dailyUse: 2.6, smoke: 69.0, eat: 39.1, vape: 11.9, dab: 1.6 });
    expect(rate('Women')).toMatchObject({ currentUse: 12.8, smoke: 74.2, eat: 46.4 });
    expect(rate('College degree')).toMatchObject({ smoke: 62.7, eat: 59.0, dab: 6.5 });
    expect(data.useSource).toMatchObject({ surveyYear: 2022, publishedOn: '2025-04-10', url: 'https://www.cdc.gov/mmwr/volumes/74/wr/mm7412a1.htm' });
    expect(data.useSource!.covers).toContain('Missouri is not one of them');
  });

  it('combines two survey age groups by the years each covers', () => {
    near(bandRate(data.useRates, AGE_BANDS[0]!, (entry) => entry.vape), (44.7 * 4 + 36.6 * 10) / 14);
    near(bandRate(data.useRates, AGE_BANDS[1]!, (entry) => entry.eat), (48.3 + 46.4) / 2);
    near(bandRate(data.useRates, AGE_BANDS[2]!, (entry) => entry.dab), 4.6);
    expect(bandRate(data.useRates.filter((entry) => entry.label !== '25 to 34'), AGE_BANDS[0]!, (entry) => entry.vape)).toBeNull();
  });
});

describe('consumers by age and by product in an area', () => {
  const area = { adults21Plus: 1000, estimatedConsumers: 200, shareAdults2134: 0, shareAdults3554: 0, shareAdults5564: 1, shareAdults65Plus: 0 };

  it('puts every consumer in the one age group an area has, then applies that age group’s shares', () => {
    const fields = consumerFields(area, data.useRates);
    near(fields.consumers5564, 200);
    near(fields.consumers2134, 0);
    near(fields.consumersSmoke, 200 * 0.798);
    near(fields.consumersVape, 200 * 0.164);
    near(fields.consumersDab, 200 * 0.046);
    near(fields.consumersEat, 200 * 0.346);
    near(fields.consumersDaily, (200 * 5.5) / 11.3);
  });

  it('splits consumers across age groups by adults that age times the share who used in the past month', () => {
    const fields = consumerFields({ ...area, shareAdults5564: 0.5, shareAdults65Plus: 0.5 }, data.useRates);
    near(fields.consumers5564, (200 * 11.3) / (11.3 + 6.2));
    near(fields.consumers65Plus, (200 * 6.2) / (11.3 + 6.2));
    near(fields.consumersVape, ((200 * 11.3) / 17.5) * 0.164 + ((200 * 6.2) / 17.5) * 0.119);
  });

  it('gives no figure where an age share is not published or the shares are not loaded', () => {
    expect(consumerFields({ ...area, shareAdults3554: null }, data.useRates)).toEqual(NO_CONSUMER_FIELDS);
    expect(consumerFields(area, [])).toEqual(NO_CONSUMER_FIELDS);
    expect(consumerFields({ ...area, adults21Plus: 0 }, data.useRates)).toEqual(NO_CONSUMER_FIELDS);
  });

  it('keeps every zip code’s age groups adding to its estimated consumers, and no product above them', () => {
    expect(data.zips).toHaveLength(28);
    for (const zip of data.zips) {
      near(AGE_BANDS.reduce((total, band) => total + zip[band.key]!, 0), zip.estimatedConsumers);
      for (const route of ROUTES) {
        expect(zip[ROUTE_FACTS[route].key]!).toBeGreaterThan(0);
        expect(zip[ROUTE_FACTS[route].key]!).toBeLessThan(zip.estimatedConsumers);
      }
      expect(zip.consumersDaily!).toBeLessThan(zip.estimatedConsumers);
    }
    for (const entry of data.areas) near(AGE_BANDS.reduce((total, band) => total + entry[band.key]!, 0), entry.estimatedConsumers);
  });

  it('works a zip code out the same way by hand', () => {
    const zip = zipOf('63139');
    const weights = [
      zip.shareAdults2134! * ((25.9 * 4 + 24.2 * 10) / 14),
      zip.shareAdults3554! * ((19.2 + 12.9) / 2),
      zip.shareAdults5564! * 11.3,
      zip.shareAdults65Plus! * 6.2,
    ];
    const whole = weights.reduce((total, weight) => total + weight, 0);
    const consumers = weights.map((weight) => (zip.estimatedConsumers * weight) / whole);
    near(zip.consumers2134, consumers[0]!);
    near(zip.consumers65Plus, consumers[3]!);
    near(zip.consumersVape, (consumers[0]! * ((44.7 * 4 + 36.6 * 10) / 14) + consumers[1]! * ((30.9 + 23.4) / 2) + consumers[2]! * 16.4 + consumers[3]! * 11.9) / 100);
  });
});

describe('the consumer view', () => {
  it('counts zip codes by distance from the store, nearest first', () => {
    expect(REACHES.map((reach) => [reach.label, within(data.zips, reach.miles).length])).toEqual([
      ['Within 1 mile', 6],
      ['Within 2.5 miles', 15],
      ['Within 5 miles', 28],
    ]);
    expect(within(data.zips, 1).map((zip) => zip.zip).sort()).toEqual(['63105', '63110', '63112', '63117', '63139', '63143']);
  });

  it('adds the zip codes up', () => {
    const sum = totals(within(data.zips, 5));
    expect(sum.areas).toBe(28);
    expect(sum.adults21Plus).toBe(424882);
    near(sum.estimatedConsumers, data.zips.reduce((total, zip) => total + zip.estimatedConsumers, 0));
    near(sum.consumersEat, data.zips.reduce((total, zip) => total + zip.consumersEat!, 0));
    expect(rounded(94936.4)).toBe('94,940');
    expect(percent(1, 3)).toBe('33%');
    expect(percent(1, 0)).toBe('0%');
  });

  it('orders products the way the site orders them and offers each on the map', () => {
    expect(ROUTES.map((route) => ROUTE_FACTS[route].products)).toEqual(['Flower and Pre-Rolls', 'Vape', 'Concentrates', 'Edibles']);
    expect(MAP_CHOICES.map((choice) => choice.label)).toEqual(['All consumers', 'Flower and Pre-Rolls', 'Vape', 'Concentrates', 'Edibles', 'Daily or near-daily']);
    for (const choice of MAP_CHOICES) expect(MEASURES.some((measure) => measure.key === choice.key), choice.key).toBe(true);
    for (const measure of MEASURES.filter((candidate) => candidate.group.startsWith('Consumers by'))) {
      expect(measure.kind).toBe('estimated-count');
      expect(measure.basis).toContain('Missouri not among them');
    }
  });

  it('shows what each age group does, from the survey', () => {
    const uses = bandUse(data.useRates);
    expect(uses.map((use) => use.band.label)).toEqual(['21 to 34', '35 to 54', '55 to 64', '65 and older']);
    near(uses[3]!.routes.smoke, 69.0);
    near(uses[3]!.daily, (2.6 / 6.2) * 100);
    expect(bandUse([])).toEqual([]);
    expect(bandUse(data.useRates.filter((entry) => entry.label !== '55 to 64'))).toEqual([]);
  });

  it('ranks zip codes by count and by share of their consumers', () => {
    const top = topZips(data.zips, 'consumersVape', 3);
    expect(top[0]!.consumersVape!).toBeGreaterThanOrEqual(top[1]!.consumersVape!);
    expect(top[2]!.consumersVape!).toBeGreaterThanOrEqual(Math.max(...data.zips.filter((zip) => !top.includes(zip)).map((zip) => zip.consumersVape!)));
    const young = topByShare(data.zips, ['consumers2134'], 28);
    expect(consumerShare(young[0]!, ['consumers2134'])).toBeGreaterThan(consumerShare(young[27]!, ['consumers2134']));
    expect(young[0]!.zip).toBe([...data.zips].sort((a, b) => b.consumers2134! / b.estimatedConsumers - a.consumers2134! / a.estimatedConsumers)[0]!.zip);
    near(consumerShare(young[0]!, ['consumers2134', 'consumers3554', 'consumers5564', 'consumers65Plus']), 1);
  });

  it('writes its findings from the figures', () => {
    const reach = REACHES[2]!;
    const zips = within(data.zips, reach.miles);
    const sum = totals(zips);
    const found = findings(zips, data.useRates, reach);
    expect(found.map((finding) => finding.id)).toEqual(['products', 'daily', 'age', 'leads:consumers2134', 'leads:consumers3554', 'where', 'youngest']);
    expect(found[0]!.title).toBe('Most consumers smoke it');
    expect(found[0]!.text).toContain(`${rounded(sum.estimatedConsumers)} adults`);
    expect(found[0]!.text).toContain(`${rounded(sum.consumersSmoke)} smoke it, ${rounded(sum.consumersEat)} eat it, ${rounded(sum.consumersVape)} vape it and ${rounded(sum.consumersDab)} dab it`);
    expect(found[1]!.title).toBe(`${percent(sum.consumersDaily, sum.estimatedConsumers)} of consumers use on 20 or more days a month`);
    expect(found[3]!.title).toBe('Flower and Pre-Rolls, Vape and Concentrates: highest among consumers aged 21 to 34');
    expect(found[4]!.title).toBe('Edibles: highest among consumers aged 35 to 54');
    expect(found[4]!.text).toContain('47% eat it, against 35% of those aged 55 to 64');
    expect(found[5]!.text).toContain(`Vape: ${topZips(zips, 'consumersVape', 1)[0]!.zip} (`);
    expect(found[6]!.text).toContain(`in ${topByShare(zips, ['consumers2134'], 1)[0]!.zip} (`);
    expect(findings(within(data.zips, 1), data.useRates, REACHES[0]!)[0]!.text).toContain('the 6 zip codes within 1 mile of the store');
    expect(findings(zips, [], reach)).toEqual([]);
    expect(findings([], data.useRates, reach)).toEqual([]);
  });

  it('follows changed survey shares instead of fixed wording', () => {
    const changed = data.useRates.map((entry) => (entry.kind === 'age' ? { ...entry, eat: 99, smoke: 10 } : entry));
    const zips = data.zips.map((zip) => ({ ...zip, ...consumerFields(zip, changed) }));
    expect(findings(zips, changed, REACHES[2]!)[0]!.title).toBe('Most consumers eat it');
  });

  it('opens on the consumer view, calls people consumers and names where the shares come from', () => {
    const page = read('web/app/pages/DemographicsPage.tsx');
    expect(page).toMatch(/useState<Part>\('consumers'\)/);
    expect(page).toMatch(/\['consumers', 'Who consumes what', '[^']+'\],\n\s+\['people'/);
    const part = read('web/app/parts/Consumers.tsx');
    expect(`${part}${read('web/app/demographics/consumers.ts')}`.match(/\busers?\b/gi)).toBeNull();
    expect(part).toContain('Only age is applied.');
    expect(part).toContain('longDate(source.publishedOn)');
    expect(part).toContain('href="/customer-groups"');
    expect(read('web/app/parts/PatientSpending.tsx')).toContain('Statewide, not local.');
    expect(read('web/app/styles/index.css')).toContain("@import './consumers.css';");
  });
});
