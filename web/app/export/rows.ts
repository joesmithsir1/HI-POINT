import type { CultivationStrain, Deal, MenuProduct, PricePointCategory } from '../../../src/shared/api';
import { money } from '../format';
import type { Grid } from './table';

const notStated = (text: string): string => (text === '' ? 'Not stated' : text);

export const DEAL_HEADERS = [
  'Category',
  'Brand',
  'Product',
  'Form and weight',
  'Single item or pack',
  'List price',
  'Promotional price',
  'Percent off',
  'Promotional price out the door, adult-use',
  'Promotional price out the door, medical',
  'Tax gap, adult-use over medical',
];

export function dealRow(deal: Deal & { isSingle?: boolean }): string[] {
  return [
    deal.category,
    notStated(deal.brand),
    deal.productName,
    deal.formWeight,
    deal.isSingle === false ? 'Pack or bundle' : 'Single item',
    money(deal.listPrice),
    money(deal.promoPrice),
    `${deal.percentOff}%`,
    money(deal.outTheDoorAdultUse),
    money(deal.outTheDoorMedical),
    money(deal.outTheDoorAdultUse - deal.outTheDoorMedical),
  ];
}

export const MENU_HEADERS = [
  'Category',
  'Brand',
  'Product',
  'Form',
  'Weight or size',
  'Extract tier',
  'Strain type',
  'Single item or pack',
  'THC',
  'List price',
  'List price out the door, adult-use',
  'List price out the door, medical',
  'Tax gap, adult-use over medical',
  'Promotional price today',
];

export function menuRow(product: MenuProduct): string[] {
  return [
    product.category,
    notStated(product.brand),
    product.productName,
    product.form,
    product.weightOrSize,
    product.extractTier,
    product.strainType,
    product.isSingle ? 'Single item' : product.packCount === null ? 'Pack or bundle' : `Pack of ${product.packCount}`,
    product.thc === null ? 'Not stated' : `${product.thc}${product.thcUnit === '%' ? '%' : ' mg'}`,
    money(product.listPrice),
    money(product.listOutTheDoorAdultUse),
    money(product.listOutTheDoorMedical),
    money(product.listOutTheDoorAdultUse - product.listOutTheDoorMedical),
    product.promoPrice === null ? 'None' : money(product.promoPrice),
  ];
}

export function pricePointGrid(category: PricePointCategory): Grid {
  const rows: string[][] = [];
  for (const group of category.groups) {
    for (const [kind, points] of [['List price', group.list], ['Promotional price', group.promotional]] as const) {
      for (const point of points) {
        rows.push([
          group.formWeight,
          kind,
          money(point.price),
          money(point.outTheDoorAdultUse),
          money(point.outTheDoorMedical),
          money(point.outTheDoorAdultUse - point.outTheDoorMedical),
          String(point.products),
        ]);
      }
    }
  }
  return { headers: ['Form and weight', 'List or promotional', 'Price', 'Out the door, adult-use', 'Out the door, medical', 'Tax gap, adult-use over medical', 'Products at this price'], rows };
}

export function strainGrid(strains: CultivationStrain[]): Grid {
  return {
    headers: ['Strain', 'Strain type', 'Line', 'THC, lowest', 'THC, highest', '3.5 g list price before tax', 'Listings on the menu'],
    rows: strains.flatMap((strain) =>
      strain.lines.map((line) => [
        strain.name,
        strain.strainType,
        line.line,
        line.thcLow === null ? 'Not stated' : `${line.thcLow}%`,
        line.thcHigh === null ? 'Not stated' : `${line.thcHigh}%`,
        line.eighthListPrice === null ? 'Not listed' : money(line.eighthListPrice),
        String(line.listings),
      ]),
    ),
  };
}

export async function everyPage<Page extends { total: number; pageSize: number }, Row>(
  load: (page: number) => Promise<Page | null>,
  rowsOf: (page: Page) => Row[],
  report: (progress: string) => void,
): Promise<Row[] | null> {
  const rows: Row[] = [];
  for (let number = 1; ; number += 1) {
    const page = await load(number);
    if (page === null) return null;
    rows.push(...rowsOf(page));
    const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
    if (number >= pages) return rows;
    report(`Reading page ${number + 1} of ${pages}.`);
  }
}
