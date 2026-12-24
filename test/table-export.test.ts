import { describe, expect, it } from 'vitest';
import type { CultivationStrain, Deal, MenuProduct, PricePointCategory } from '../src/shared/api';
import { columnName, workbook } from '../web/app/export/excel';
import { plainFileName } from '../web/app/export/outline';
import { reviewChartSvg } from '../web/app/export/review-chart-svg';
import { DEAL_HEADERS, dealRow, everyPage, MENU_HEADERS, menuRow, pricePointGrid, strainGrid } from '../web/app/export/rows';
import { cellValue, tableHtml, tableText, type TableData } from '../web/app/export/table';
import { unzip, xmlProblem } from './support/unzip';

const decoder = new TextDecoder();
const data: TableData = {
  title: 'Test store: prices & "quotes" <tags>',
  note: 'List prices before tax',
  headers: ['Product', 'List price', 'Share', 'Count', 'Code'],
  rows: [
    ['Item one,\n3.5 g', '$1,250.50', '2.5%', '1,311', '0123'],
    ['Item & two', 'None', '', '0', 'AB<1>'],
  ],
};

describe('reading a value for a spreadsheet', () => {
  it('turns prices, percents and plain numbers into numbers, each with its format', () => {
    expect(cellValue('$40.00')).toEqual({ kind: 'number', value: 40, format: 'currency' });
    expect(cellValue('-$1,250.5')).toEqual({ kind: 'number', value: -1250.5, format: 'currency' });
    expect(cellValue('10%')).toEqual({ kind: 'number', value: 0.1, format: 'percent0' });
    expect(cellValue('4.225%')).toEqual({ kind: 'number', value: 0.04225, format: 'percent3' });
    expect(cellValue('13.98%')).toEqual({ kind: 'number', value: 0.1398, format: 'percent2' });
    expect(cellValue(' 1,311 ')).toEqual({ kind: 'number', value: 1311, format: 'integer' });
    expect(cellValue('977')).toEqual({ kind: 'number', value: 977, format: 'integer' });
    expect(cellValue('4.85')).toEqual({ kind: 'number', value: 4.85, format: 'decimal' });
    expect(cellValue('0')).toEqual({ kind: 'number', value: 0, format: 'integer' });
  });

  it('leaves everything else as the text it is, so codes and mixed values are not changed', () => {
    for (const text of ['0123', 'DIS000210', '4.8 stars', '3.5 g', '10 of 31', 'None', '$40.00, 25% off', '1,23', '12345678901234567890', 'December 19, 2026', '1e5', '']) {
      expect(cellValue(text)).toEqual({ kind: 'text', text });
    }
  });
});

describe('a copied table', () => {
  it('is plain text with tabs between columns, one row per line, under its title and note', () => {
    expect(tableText(data)).toBe(
      ['Test store: prices & "quotes" <tags>', 'List prices before tax', '', 'Product\tList price\tShare\tCount\tCode', 'Item one, 3.5 g\t$1,250.50\t2.5%\t1,311\t0123', 'Item & two\tNone\t\t0\tAB<1>'].join('\n'),
    );
    expect(tableText({ ...data, title: '', note: '' }).startsWith('Product\t')).toBe(true);
  });

  it('is also a real table for email and documents, with every value escaped', () => {
    const html = tableHtml(data);
    expect(xmlProblem(html.replace(/^/, '<div>').concat('</div>'))).toBeNull();
    expect(html).toContain('Test store: prices &amp; &quot;quotes&quot; &lt;tags&gt;');
    expect(html.match(/<th /g)!.length).toBe(5);
    expect(html.match(/<tr>/g)!.length).toBe(3);
    expect(html).toContain('>AB&lt;1&gt;</td>');
    expect(html).toMatch(/text-align:right;">\$1,250\.50<\/td>/);
    expect(html).toMatch(/text-align:left;">None<\/td>/);
  });

  it('names its file after the whole title', () => {
    expect(plainFileName('Hi-Pointe Cannabis menu, Flower, as of December 19, 2026', 'xlsx')).toBe('Hi-Pointe Cannabis menu, Flower, as of December 19, 2026.xlsx');
    expect(plainFileName('A/B: "C"?', 'png')).toBe('A B C.png');
    expect(plainFileName('', 'xlsx')).toBe('Hi-Pointe Cannabis.xlsx');
  });
});

describe('the Excel workbook', () => {
  const files = unzip(workbook(data, 'Hi-Pointe Cannabis', '2026-12-20T18:00:00Z'));
  const sheet = decoder.decode(files.get('xl/worksheets/sheet1.xml')!);

  it('is a complete package with sound parts', () => {
    expect([...files.keys()]).toEqual(['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/styles.xml']);
    for (const [name, bytes] of files) expect([name, xmlProblem(decoder.decode(bytes))]).toEqual([name, null]);
    for (const [, part] of decoder.decode(files.get('[Content_Types].xml')!).matchAll(/PartName="\/([^"]+)"/g)) expect(files.has(part!), part).toBe(true);
  });

  it('puts the title, the note, a header row that stays in view, and then the rows', () => {
    expect(sheet).toContain('<row r="1"><c r="A1" t="inlineStr" s="1"><is><t>Test store: prices &amp; &quot;quotes&quot; &lt;tags&gt;</t></is></c></row>');
    expect(sheet).toContain('<row r="2"><c r="A2" t="inlineStr" s="2"><is><t>List prices before tax</t></is></c></row>');
    expect(sheet).toContain('<c r="A4" t="inlineStr" s="3"><is><t>Product</t></is></c>');
    expect(sheet).toContain('<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>');
    expect(sheet).toContain('<autoFilter ref="A4:E6"/>');
    expect(sheet.match(/<col /g)!.length).toBe(5);
  });

  it('stores numbers as numbers and text as text', () => {
    expect(sheet).toContain('<c r="B5" s="5"><v>1250.5</v></c>');
    expect(sheet).toContain('<c r="C5" s="9"><v>0.025</v></c>');
    expect(sheet).toContain('<c r="D5" s="6"><v>1311</v></c>');
    expect(sheet).toContain('<c r="E5" t="inlineStr" s="4"><is><t>0123</t></is></c>');
    expect(sheet).toContain('<c r="B6" t="inlineStr" s="4"><is><t>None</t></is></c>');
    expect(sheet).not.toContain('r="C6"');
    expect(sheet).toContain('<c r="E6" t="inlineStr" s="4"><is><t>AB&lt;1&gt;</t></is></c>');
  });

  it('starts at the header row when there is no title or note, and names columns past Z', () => {
    const bare = decoder.decode(unzip(workbook({ ...data, title: '', note: '' }, 'A', '2026-12-20T18:00:00Z')).get('xl/worksheets/sheet1.xml')!);
    expect(bare).toContain('<row r="1" ht="30" customHeight="1"><c r="A1"');
    expect(bare).toContain('<autoFilter ref="A1:E3"/>');
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
});

describe('rows built for an export', () => {
  const deal: Deal = { id: 1, category: 'Flower', brand: '', productName: 'Test flower', formWeight: 'Whole flower, 3.5 g', listPrice: 40, promoPrice: 30, percentOff: 25, outTheDoorAdultUse: 34.19, outTheDoorMedical: 32.47 };

  it('give a promotion one value per column, with list and promotional prices apart', () => {
    expect(DEAL_HEADERS).toHaveLength(dealRow(deal).length);
    expect(dealRow(deal)).toEqual(['Flower', 'Not stated', 'Test flower', 'Whole flower, 3.5 g', 'Single item', '$40.00', '$30.00', '25%', '$34.19', '$32.47', '$1.72']);
    expect(dealRow({ ...deal, brand: 'Brand', isSingle: false })[4]).toBe('Pack or bundle');
  });

  it('give a menu product one value per column', () => {
    const product: MenuProduct = { id: 1, listingKey: '', category: 'Pre-Rolls', brand: 'Brand', productName: 'Test pre-roll', form: 'Pre-roll', weightOrSize: '1 g', extractTier: '', flowerGrade: '', strainType: 'Hybrid', thc: 24.5, thcUnit: '%', isSingle: false, packCount: 5, listPrice: 35, promoPrice: null, listOutTheDoorAdultUse: 39.89, listOutTheDoorMedical: 37.88 };
    expect(MENU_HEADERS).toHaveLength(menuRow(product).length);
    expect(menuRow(product)).toEqual(['Pre-Rolls', 'Brand', 'Test pre-roll', 'Pre-roll', '1 g', '', 'Hybrid', 'Pack of 5', '24.5%', '$35.00', '$39.89', '$37.88', '$2.01', 'None']);
    expect(menuRow({ ...product, isSingle: true, thc: 100, thcUnit: 'mg', promoPrice: 28 }).slice(7, 9).concat(menuRow({ ...product, promoPrice: 28 }).at(-1)!)).toEqual(['Single item', '100 mg', '$28.00']);
    expect(menuRow({ ...product, packCount: null, thc: null }).slice(7, 9)).toEqual(['Pack or bundle', 'Not stated']);
  });

  it('list every price point of a category, list prices and promotional prices marked', () => {
    const category: PricePointCategory = {
      category: 'Flower',
      groups: [
        { formWeight: 'Whole flower, 3.5 g', list: [{ price: 40, outTheDoorAdultUse: 45.59, outTheDoorMedical: 43.3, products: 12 }], promotional: [{ price: 30, outTheDoorAdultUse: 34.19, outTheDoorMedical: 32.47, products: 2 }] },
        { formWeight: 'Whole flower, 7 g', list: [{ price: 70, outTheDoorAdultUse: 79.78, outTheDoorMedical: 75.77, products: 3 }], promotional: [] },
      ],
    };
    const grid = pricePointGrid(category);
    expect(grid.headers).toHaveLength(7);
    expect(grid.rows).toEqual([
      ['Whole flower, 3.5 g', 'List price', '$40.00', '$45.59', '$43.30', '$2.29', '12'],
      ['Whole flower, 3.5 g', 'Promotional price', '$30.00', '$34.19', '$32.47', '$1.72', '2'],
      ['Whole flower, 7 g', 'List price', '$70.00', '$79.78', '$75.77', '$4.01', '3'],
    ]);
  });

  it('list one row for each line of each strain', () => {
    const strains: CultivationStrain[] = [
      { name: 'Strain A', strainType: 'Hybrid', lines: [{ line: 'Line one', thcLow: 22, thcHigh: 27.5, eighthListPrice: 40, listings: 3 }, { line: 'Line two', thcLow: null, thcHigh: null, eighthListPrice: null, listings: 1 }] },
      { name: 'Strain B', strainType: 'Sativa', lines: [{ line: 'Line one', thcLow: 19, thcHigh: 19, eighthListPrice: 35, listings: 1 }] },
    ];
    expect(strainGrid(strains).rows).toEqual([
      ['Strain A', 'Hybrid', 'Line one', '22%', '27.5%', '$40.00', '3'],
      ['Strain A', 'Hybrid', 'Line two', 'Not stated', 'Not stated', 'Not listed', '1'],
      ['Strain B', 'Sativa', 'Line one', '19%', '19%', '$35.00', '1'],
    ]);
  });

  it('read every page of a long list, in order, and give up cleanly if a page fails', async () => {
    const pages = [[1, 2, 3], [4, 5, 6], [7]];
    const asked: number[] = [];
    const said: string[] = [];
    const load = async (page: number): Promise<{ total: number; pageSize: number; rows: number[] }> => (asked.push(page), { total: 7, pageSize: 3, rows: pages[page - 1] ?? [] });
    expect(await everyPage(load, (page) => page.rows, (progress) => said.push(progress))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(asked).toEqual([1, 2, 3]);
    expect(said).toEqual(['Reading page 2 of 3.', 'Reading page 3 of 3.']);
    expect(await everyPage(async (page) => (page === 2 ? null : { total: 7, pageSize: 3, rows: [1] }), (page) => page.rows, () => undefined)).toBeNull();
    expect(await everyPage(async () => ({ total: 0, pageSize: 3, rows: [] as number[] }), (page) => page.rows, () => undefined)).toEqual([]);
  });
});

describe('the chart picture', () => {
  it('is a standalone drawing with its title, its note, the axis and the latest count', () => {
    const svg = reviewChartSvg('Store & Co: Google reviews to date', 'By the month each review was posted', [
      { month: '2024-11', reviewsToDate: 10 },
      { month: '2025-06', reviewsToDate: 1200 },
      { month: '2026-12', reviewsToDate: 2107 },
    ]);
    expect(xmlProblem(svg)).toBeNull();
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="620"')).toBe(true);
    expect(svg).toContain('>Store &amp; Co: Google reviews to date</text>');
    expect(svg).toContain('>By the month each review was posted</text>');
    expect(svg).toContain('>2,107</text>');
    expect(svg).toContain('>2025</text>');
    expect(svg).toContain('>2026</text>');
    expect(svg).toContain('>2,000</text>');
    expect(svg).not.toMatch(/url\(|href=|<image|<foreignObject|var\(/);
  });
});
