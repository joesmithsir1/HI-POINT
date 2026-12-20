const MONEY = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const COUNT = new Intl.NumberFormat('en-US');

export function money(amount: number): string {
  return MONEY.format(amount);
}

export function count(value: number): string {
  return COUNT.format(value);
}

export function percentOf(part: number, whole: number): string {
  return whole === 0 ? '0%' : `${Math.round((part / whole) * 100)}%`;
}

export function rate(value: number): string {
  return `${(value * 100).toFixed(3)}%`;
}

export function productTitle(brand: string, productName: string): string {
  if (brand === '' || productName.toLowerCase().startsWith(brand.toLowerCase())) return productName;
  return `${brand}, ${productName}`;
}
