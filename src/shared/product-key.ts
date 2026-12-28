import type { MenuProduct, PromotionRow } from './api';

const WEIGHT = /[\s|,(\[-]*\b\d*\.?\d+\s?(?:g|grams?)\b[)\]]?(?![\s|,]*(?:ea\b|\d+\s?(?:ct|pk|pack)))/gi;
const DIVIDER = /\s*\|{1,2}\s*/g;
const FORM_WEIGHT = /, (\d+(?:\.\d+)? (?:g|mg)\b.*)$/;

export function plainName(name: string): string {
  const plain = name.replace(WEIGHT, '').replace(/[\s|,-]+$/, '').trim();
  return plain.length < 3 ? name : plain;
}

export function splitFormWeight(text: string): { form: string; size: string } {
  const found = FORM_WEIGHT.exec(text);
  return found === null ? { form: text, size: '' } : { form: text.slice(0, found.index), size: found[1]! };
}

export function titleOf(brand: string, name: string): string {
  const plain = plainName(name).replace(DIVIDER, ', ');
  const first = (text: string): string => (text.toLowerCase().match(/[a-z0-9]+/) ?? [''])[0];
  return brand === '' || first(plain) === first(brand) ? plain : `${brand}, ${plain}`;
}

const keyFrom = (parts: Array<string | number | boolean | null>): string => JSON.stringify(parts).toLowerCase();

export const menuKey = (row: MenuProduct): string => keyFrom([row.category, row.brand, plainName(row.productName), row.form, row.extractTier, row.isSingle, row.packCount]);
export const promotionKey = (row: PromotionRow): string => keyFrom([row.category, row.brand, plainName(row.productName), splitFormWeight(row.formWeight).form, row.isSingle]);
