import { LIMITS, type PinInput, type ShoppingItem } from '../../src/shared/api';
import { hash } from './grab';

export interface SavedLink {
  url: string;
  title: string;
}

export function addressOf(typed: string): string | null {
  const value = typed.trim();
  if (value === '' || /\s/.test(value)) return null;
  const address = /^https:\/\//i.test(value) ? value : `https://${value}`;
  if (address.length > LIMITS.path) return null;
  const host = /^https:\/\/([^/?#]+)/i.exec(address)?.[1] ?? '';
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?$/i.test(host) ? address : null;
}

export function siteOf(address: string): string {
  return (/^https:\/\/([^/?#:]+)/i.exec(address)?.[1] ?? '').toLowerCase().replace(/^www\./, '');
}

function readable(part: string): string {
  let words = part;
  try {
    words = decodeURIComponent(part);
  } catch {
    words = part;
  }
  return words
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/[-_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleOfAddress(address: string): string {
  const site = siteOf(address);
  const path = address.replace(/^https:\/\/[^/?#]+/i, '').replace(/[?#].*$/, '');
  const parts = path.split('/').map(readable).filter((part) => /[A-Za-z]{3,}/.test(part) && part.length >= 6);
  const best = parts.sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length)[0];
  if (best === undefined) return site;
  return `${best.charAt(0).toUpperCase()}${best.slice(1)}, ${site}`.slice(0, LIMITS.title);
}

export function linkPin(typed: string, title: string): PinInput | null {
  const address = addressOf(typed);
  if (address === null) return null;
  const named = title.trim().replace(/\s+/g, ' ');
  return { itemKey: `link:${hash(address)}`, title: (named === '' ? titleOfAddress(address) : named).slice(0, LIMITS.title), detail: siteOf(address), path: address };
}

export function parsePrice(typed: string): number | null {
  const value = typed.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(value)) return null;
  const cents = Math.round(Number(value) * 100);
  return cents <= LIMITS.priceCents ? cents : null;
}

export function priceText(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function lineCents(item: Pick<ShoppingItem, 'priceCents' | 'quantity'>): number | null {
  return item.priceCents === null ? null : item.priceCents * item.quantity;
}

export interface ShoppingTotals {
  items: number;
  bought: number;
  listedCents: number;
  spentCents: number;
  leftCents: number;
  unpriced: number;
  percent: number;
}

export function shoppingTotals(items: ShoppingItem[]): ShoppingTotals {
  const bought = items.filter((item) => item.boughtAt !== null);
  const sum = (list: ShoppingItem[]): number => list.reduce((total, item) => total + (lineCents(item) ?? 0), 0);
  const listedCents = sum(items);
  const spentCents = sum(bought);
  return {
    items: items.length,
    bought: bought.length,
    listedCents,
    spentCents,
    leftCents: listedCents - spentCents,
    unpriced: items.filter((item) => item.priceCents === null).length,
    percent: items.length === 0 ? 0 : Math.round((bought.length / items.length) * 100),
  };
}

export function shoppingSummary(totals: ShoppingTotals): string {
  const parts = [`${totals.bought} of ${totals.items} bought`, `${priceText(totals.spentCents)} spent of ${priceText(totals.listedCents)} listed`];
  if (totals.unpriced > 0) parts.push(`${totals.unpriced} with no price`);
  return parts.join(', ');
}

export function storeSearches(name: string): Array<{ store: string; address: string }> {
  const query = encodeURIComponent(name.trim());
  return query === ''
    ? []
    : [
        { store: 'Amazon', address: `https://www.amazon.com/s?k=${query}` },
        { store: 'Google Shopping', address: `https://www.google.com/search?tbm=shop&q=${query}` },
      ];
}

export interface ShoppingDraft {
  name: string;
  price: string;
  quantity: string;
  link: string;
  note: string;
}

export const BLANK_SHOPPING: ShoppingDraft = { name: '', price: '', quantity: '1', link: '', note: '' };

export function shoppingInput(draft: ShoppingDraft): { input: { name: string; url: string; priceCents: number | null; quantity: number; note: string } } | { problem: string } {
  const name = draft.name.trim();
  if (name === '') return { problem: 'Enter what to buy.' };
  const priceCents = draft.price.trim() === '' ? null : parsePrice(draft.price);
  if (draft.price.trim() !== '' && priceCents === null) return { problem: 'Enter the price as dollars and cents, such as 24.99.' };
  const quantity = Number(draft.quantity.trim() === '' ? '1' : draft.quantity.trim());
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > LIMITS.quantity) return { problem: 'Enter how many as a whole number.' };
  const url = draft.link.trim() === '' ? '' : addressOf(draft.link);
  if (url === null) return { problem: 'The store link must be a web address, such as https://www.example.com/item.' };
  return { input: { name, url, priceCents, quantity, note: draft.note.trim() } };
}

export function draftOf(item: ShoppingItem): ShoppingDraft {
  return { name: item.name, price: item.priceCents === null ? '' : (item.priceCents / 100).toFixed(2), quantity: String(item.quantity), link: item.url, note: item.note };
}

export interface PictureSize {
  width: number;
  height: number;
}

export function fitSide(size: PictureSize, max: number): PictureSize {
  const longest = Math.max(size.width, size.height);
  if (longest <= max) return { width: Math.max(1, Math.round(size.width)), height: Math.max(1, Math.round(size.height)) };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

export const SHRINK_QUALITIES = [0.86, 0.76, 0.66, 0.56];
export const SHRINK_SIDES = [1, 0.8, 0.64, 0.5, 0.4, 0.3];

export function shrinkPlan(size: PictureSize, max: number): Array<PictureSize & { quality: number }> {
  const plan: Array<PictureSize & { quality: number }> = [];
  for (const factor of SHRINK_SIDES) for (const quality of SHRINK_QUALITIES) plan.push({ ...fitSide(size, Math.round(max * factor)), quality });
  return plan;
}

export function sizeText(bytes: number): string {
  return bytes < 1000 ? `${bytes} bytes` : `${Math.round(bytes / 1000).toLocaleString('en-US')} KB`;
}

export function pictureTitle(fileName: string): string {
  const name = fileName.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (name === '' ? 'Picture' : name).slice(0, LIMITS.title);
}
