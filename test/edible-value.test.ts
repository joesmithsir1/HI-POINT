import { describe, expect, it } from 'vitest';
import type { EdiblePrice } from '../src/shared/api';
import { ALL_KINDS, amountRows, bestByStore, kindsIn, piecesNote, pricesFor, standingAt, valueFinding } from '../web/app/edible-value';

const price = (store: string, thcMg: number, paid: number, change: Partial<EdiblePrice> = {}): EdiblePrice => ({
  store,
  isHiPointe: store === 'Hi-Pointe Cannabis',
  milesFromHiPointe: store === 'Hi-Pointe Cannabis' ? 0 : 1,
  menuAsOf: '2026-12-23',
  kind: 'Gummies and chews',
  thcMg,
  promotional: false,
  brand: 'Brand',
  productName: `${store} ${thcMg}mg`,
  pieces: null,
  price: paid,
  outTheDoorAdultUse: paid * 1.18,
  outTheDoorMedical: paid * 1.13,
  packages: 1,
  ...change,
});

const PRICES = [
  price('Hi-Pointe Cannabis', 100, 12),
  price('Hi-Pointe Cannabis', 100, 10, { kind: 'Drinks' }),
  price('Hi-Pointe Cannabis', 1000, 65),
  price('Hi-Pointe Cannabis', 240, 50),
  price('CODES', 100, 9.5),
  price('CODES', 1000, 79),
  price('Key', 100, 8),
  price('Key', 40, 9),
  price('Key', 100, 1, { promotional: true }),
];
const all = pricesFor(PRICES, ALL_KINDS, false, 'price');

describe('edibles by THC', () => {
  it('rank each store by its most THC for the money', () => {
    expect(bestByStore(all).map((row) => [row.store, row.thcMg, row.perHundred])).toEqual([
      ['Hi-Pointe Cannabis', 1000, 6.5],
      ['CODES', 1000, 7.9],
      ['Key', 100, 8],
    ]);
  });

  it('set Hi-Pointe beside the lowest competitor only at the same THC', () => {
    expect(amountRows(all).map((row) => [row.thcMg, row.hiPointe?.paid ?? null, row.competitor?.paid ?? null, standingAt(row)])).toEqual([
      [100, 10, 8, 'higher'],
      [240, 50, null, 'alone'],
      [1000, 65, 79, 'lower'],
    ]);
    expect(standingAt(amountRows(pricesFor([price('Hi-Pointe Cannabis', 100, 10), price('CODES', 100, 9)], ALL_KINDS, false, 'price'))[0]!)).toBe('same');
  });

  it('narrow to one kind, one tax and promotional prices', () => {
    expect(kindsIn(PRICES)).toEqual(['Gummies and chews', 'Drinks']);
    expect(pricesFor(PRICES, 'Drinks', false, 'outTheDoorMedical').map((row) => row.paid)).toEqual([10 * 1.13]);
    expect(pricesFor(PRICES, ALL_KINDS, true, 'price').map((row) => row.paid)).toEqual([1]);
  });

  it('say in one line who leads and where Hi-Pointe stands', () => {
    expect(valueFinding(amountRows(all), bestByStore(all))).toBe(
      'Hi-Pointe Cannabis has the most THC for the money: 1,000 mg for $65.00. Of the 2 amounts of THC that Hi-Pointe and a competitor both sell, Hi-Pointe has the lowest price on 1, the same on 0, and a competitor is lower on 1.',
    );
    expect(valueFinding([], [])).toBe('');
  });

  it('show the pieces beside a compared price, and only for edibles', () => {
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: 10, competitor: 10 } })).toBe(', 10 pieces');
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: null, competitor: 20 } })).toBe('. Competitor: 20 pieces');
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: null, competitor: null } })).toBe('');
    expect(piecesNote({ category: 'Flower', pieces: { hiPointe: 2, competitor: 2 } })).toBe('');
  });
});
