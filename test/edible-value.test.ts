import { describe, expect, it } from 'vitest';
import type { EdiblePrice } from '../src/shared/api';
import { besideAt, describedAt, piecesNote, standingAt } from '../web/app/edible-value';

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

describe('edibles with the same THC at two stores', () => {
  const shown = (competitor: string) => besideAt(PRICES, competitor, 'price').map((row) => [row.thcMg, row.hiPointe.paid, row.competitor.paid, standingAt(row)]);

  it('sets the lowest list price at each store side by side, only where both sell that amount', () => {
    expect(shown('CODES')).toEqual([
      [100, 10, 9.5, 'same'],
      [1000, 65, 79, 'lower'],
    ]);
    expect(shown('Key')).toEqual([[100, 10, 8, 'higher']]);
    expect(shown('A store with no edibles')).toEqual([]);
  });

  it('never uses a promotional price, and adds tax when asked', () => {
    expect(besideAt(PRICES, 'Key', 'price')[0]!.competitor.promotional).toBe(false);
    expect(besideAt(PRICES, 'Key', 'outTheDoorMedical')[0]!.competitor.paid).toBe(8 * 1.13);
  });

  it('names the package with its pieces', () => {
    expect(describedAt({ ...price('CODES', 100, 9, { pieces: 10 }), paid: 9 })).toBe('CODES 100mg, 10 pieces');
    expect(describedAt({ ...price('CODES', 100, 9), paid: 9 })).toBe('CODES 100mg');
  });

  it('show the pieces beside a compared price, and only for edibles', () => {
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: 10, competitor: 10 } })).toBe(', 10 pieces');
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: null, competitor: 20 } })).toBe('. Competitor: 20 pieces');
    expect(piecesNote({ category: 'Edibles', pieces: { hiPointe: null, competitor: null } })).toBe('');
    expect(piecesNote({ category: 'Flower', pieces: { hiPointe: 2, competitor: 2 } })).toBe('');
  });
});
