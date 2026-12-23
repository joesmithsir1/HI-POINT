import type {
  CultivationLine,
  CultivationStrain,
  CultivationStrains,
  CustomerReviews,
  HeadToHead,
  ReviewExample,
  ReviewFinding,
  ReviewHistory,
  ReviewPoint,
  ReviewTone,
} from '../shared/api';
import { json } from './http';
import { dollars, withTax } from './stores';

interface StoreRow {
  id: number;
  name: string;
  isHiPointe: number;
  miles: number;
  adultUseRate: number;
  medicalRate: number;
  googleRating: number | null;
  googleReviewCount: number | null;
  googleRatingOn: string | null;
  menuCapturedOn: string | null;
}

const STORES = `SELECT id, name, is_hi_pointe AS isHiPointe, miles_from_hi_pointe AS miles, adult_use_tax_rate AS adultUseRate, medical_tax_rate AS medicalRate,
  google_rating AS googleRating, google_review_count AS googleReviewCount, google_rating_on AS googleRatingOn, menu_captured_on AS menuCapturedOn FROM stores ORDER BY miles_from_hi_pointe, id`;

export async function readHeadToHead(db: D1Database): Promise<Response> {
  const [stores, categories, lower, strains] = await db.batch([
    db.prepare(STORES),
    db.prepare(
      `SELECT store_id AS storeId, captured_on AS capturedOn, category, shared_products AS sharedProducts, hi_pointe_lower AS hiPointeLower,
              same_price AS samePrice, competitor_lower AS competitorLower
       FROM head_to_head_categories ORDER BY store_id, category_order, category`,
    ),
    db.prepare(
      `SELECT id, store_id AS storeId, category, brand, form_weight AS formWeight, hi_pointe_list_cents AS hiPointeCents, competitor_list_cents AS competitorCents, hi_pointe_pieces AS hiPointePieces, competitor_pieces AS competitorPieces
       FROM lower_priced_products ORDER BY store_id, category_order, hi_pointe_list_cents - competitor_list_cents DESC, brand COLLATE NOCASE, form_weight, id`,
    ),
    db.prepare('SELECT store_id AS storeId, strain FROM flower_strains ORDER BY strain COLLATE NOCASE'),
  ]);
  const storeRows = (stores?.results ?? []) as unknown as StoreRow[];
  const home = storeRows.find((store) => store.isHiPointe === 1);
  if (home === undefined) return json([]);

  const strainsByStore = new Map<number, string[]>();
  for (const row of (strains?.results ?? []) as Array<{ storeId: number; strain: string }>) {
    strainsByStore.set(row.storeId, [...(strainsByStore.get(row.storeId) ?? []), row.strain]);
  }
  const homeStrains = strainsByStore.get(home.id) ?? [];
  const homeKeys = new Set(homeStrains.map((strain) => strain.toLowerCase()));

  type CategoryRow = { storeId: number; capturedOn: string; category: string; sharedProducts: number; hiPointeLower: number; samePrice: number; competitorLower: number };
  type LowerRow = { id: number; storeId: number; category: string; brand: string; formWeight: string; hiPointeCents: number; competitorCents: number; hiPointePieces: number | null; competitorPieces: number | null };
  const categoryRows = (categories?.results ?? []) as CategoryRow[];
  const lowerRows = (lower?.results ?? []) as LowerRow[];
  const total = (rows: CategoryRow[], pick: (row: CategoryRow) => number): number => rows.reduce((sum, row) => sum + pick(row), 0);

  const report: HeadToHead[] = storeRows
    .filter((store) => store.isHiPointe !== 1 && store.menuCapturedOn !== null)
    .map((store) => {
      const mine = categoryRows.filter((row) => row.storeId === store.id);
      const theirs = strainsByStore.get(store.id) ?? [];
      const theirKeys = new Set(theirs.map((strain) => strain.toLowerCase()));
      return {
        storeId: store.id,
        name: store.name,
        milesFromHiPointe: store.miles,
        capturedOn: mine[0]?.capturedOn ?? store.menuCapturedOn!,
        sharedProducts: total(mine, (row) => row.sharedProducts),
        hiPointeLower: total(mine, (row) => row.hiPointeLower),
        samePrice: total(mine, (row) => row.samePrice),
        competitorLower: total(mine, (row) => row.competitorLower),
        categories: mine.map(({ storeId: _storeId, capturedOn: _capturedOn, ...row }) => row),
        lowerPriced: lowerRows
          .filter((row) => row.storeId === store.id)
          .map((row) => ({
            id: row.id,
            category: row.category,
            brand: row.brand,
            formWeight: row.formWeight,
            pieces: { hiPointe: row.hiPointePieces, competitor: row.competitorPieces },
            list: { hiPointe: dollars(row.hiPointeCents), competitor: dollars(row.competitorCents) },
            outTheDoorAdultUse: { hiPointe: withTax(row.hiPointeCents, home.adultUseRate), competitor: withTax(row.competitorCents, store.adultUseRate) },
            outTheDoorMedical: { hiPointe: withTax(row.hiPointeCents, home.medicalRate), competitor: withTax(row.competitorCents, store.medicalRate) },
          })),
        strains: {
          hiPointe: homeStrains.length,
          competitor: theirs.length,
          shared: homeStrains.filter((strain) => theirKeys.has(strain.toLowerCase())),
          onlyHiPointe: homeStrains.filter((strain) => !theirKeys.has(strain.toLowerCase())),
          onlyCompetitor: theirs.filter((strain) => !homeKeys.has(strain.toLowerCase())),
        },
      };
    });
  return json(report);
}

export async function readReviews(db: D1Database): Promise<Response> {
  const [stores, months] = await db.batch([
    db.prepare(STORES),
    db.prepare('SELECT store_id AS storeId, month, reviews_to_date AS reviewsToDate, rating_to_date AS ratingToDate FROM review_months ORDER BY store_id, month'),
  ]);
  const monthRows = (months?.results ?? []) as Array<{ storeId: number; month: string; reviewsToDate: number; ratingToDate: number }>;
  const report: ReviewHistory[] = ((stores?.results ?? []) as unknown as StoreRow[]).map((store) => ({
    storeId: store.id,
    name: store.name,
    isHiPointe: store.isHiPointe === 1,
    googleRating: store.googleRating,
    googleReviewCount: store.googleReviewCount,
    googleRatingOn: store.googleRatingOn,
    months: monthRows.filter((row) => row.storeId === store.id).map(({ storeId: _storeId, ...row }) => row),
  }));
  return json(report);
}

interface FlowerRow {
  brand: string;
  productName: string;
  strainType: string;
  flowerGrade: string;
  thc: number | null;
  weight: string;
  listCents: number;
  capturedOn: string;
}

function strainAndLine(row: FlowerRow): [string, string] {
  const parts = row.productName.split(' - ').map((part) => part.trim());
  const brand = row.brand.toLowerCase();
  const lead = parts[0]!.toLowerCase();
  if (parts.length >= 3 && lead !== '' && (brand.startsWith(lead) || lead.startsWith(brand)) && parts[1] !== '') return [parts[1]!, parts[2]!];
  const withoutBrand = row.productName.toLowerCase().startsWith(row.brand.toLowerCase()) ? row.productName.slice(row.brand.length).replace(/^[\s:|-]+/, '') : row.productName;
  return [withoutBrand === '' ? row.productName : withoutBrand, row.flowerGrade];
}

export async function readCultivationStrains(db: D1Database): Promise<Response> {
  const [brands, flower] = await db.batch([
    db.prepare('SELECT brand FROM cultivation_brands ORDER BY brand'),
    db.prepare(
      `SELECT products.brand AS brand, product_name AS productName, strain_type AS strainType, flower_grade AS flowerGrade, thc, weight_or_size AS weight,
              list_cents AS listCents, products.captured_on AS capturedOn
       FROM products JOIN stores ON stores.id = products.store_id
       WHERE stores.is_hi_pointe = 1 AND products.category = 'Flower' AND products.brand IN (SELECT brand FROM cultivation_brands)
       ORDER BY product_name COLLATE NOCASE, products.id`,
    ),
  ]);
  const rows = (flower?.results ?? []) as unknown as FlowerRow[];
  const strains = new Map<string, CultivationStrain & { lineIndex: Map<string, CultivationLine> }>();
  for (const row of rows) {
    const [name, lineName] = strainAndLine(row);
    const key = name.toLowerCase();
    let strain = strains.get(key);
    if (strain === undefined) {
      strain = { name, strainType: row.strainType, lines: [], lineIndex: new Map() };
      strains.set(key, strain);
    }
    let line = strain.lineIndex.get(lineName.toLowerCase());
    if (line === undefined) {
      line = { line: lineName, thcLow: null, thcHigh: null, eighthListPrice: null, listings: 0 };
      strain.lineIndex.set(lineName.toLowerCase(), line);
      strain.lines.push(line);
    }
    line.listings += 1;
    if (row.thc !== null) {
      line.thcLow = line.thcLow === null ? row.thc : Math.min(line.thcLow, row.thc);
      line.thcHigh = line.thcHigh === null ? row.thc : Math.max(line.thcHigh, row.thc);
    }
    if (row.weight === '3.5 g') {
      const price = dollars(row.listCents);
      line.eighthListPrice = line.eighthListPrice === null ? price : Math.min(line.eighthListPrice, price);
    }
  }
  const result: CultivationStrains = {
    brands: ((brands?.results ?? []) as Array<{ brand: string }>).map((row) => row.brand),
    capturedOn: rows[0]?.capturedOn ?? null,
    strains: [...strains.values()]
      .map(({ lineIndex: _lineIndex, ...strain }) => strain)
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
  };
  return json(result);
}

interface VoiceRow {
  storeId: number;
  name: string;
  isHiPointe: number;
  throughOn: string;
  reviewsRead: number;
  positive: number;
  negative: number;
  namingStaff: number;
  praisedMost: string;
  complainedMost: string;
  lead: string;
}

interface PointRow extends ReviewPoint {
  storeId: number;
  tone: ReviewTone;
}

interface ExampleRow extends ReviewExample {
  storeId: number;
  tone: ReviewTone;
}

export async function readCustomerReviews(db: D1Database): Promise<Response> {
  const [reads, points, examples, findings] = await db.batch([
    db.prepare(
      `SELECT stores.id AS storeId, stores.name AS name, stores.is_hi_pointe AS isHiPointe, through_on AS throughOn, reviews_read AS reviewsRead, positive, negative,
              naming_staff AS namingStaff, praised_most AS praisedMost, complained_most AS complainedMost, lead
       FROM review_reads JOIN stores ON stores.id = review_reads.store_id ORDER BY stores.miles_from_hi_pointe`,
    ),
    db.prepare('SELECT store_id AS storeId, tone, subject, mentions, detail FROM review_points ORDER BY store_id, tone, position'),
    db.prepare('SELECT store_id AS storeId, tone, summary, excerpt FROM review_examples ORDER BY store_id, tone, position'),
    db.prepare('SELECT kind, title, detail FROM review_findings ORDER BY kind, position'),
  ]);
  const readRows = (reads?.results ?? []) as unknown as VoiceRow[];
  const pointRows = (points?.results ?? []) as unknown as PointRow[];
  const exampleRows = (examples?.results ?? []) as unknown as ExampleRow[];
  const findingRows = (findings?.results ?? []) as Array<{ kind: 'all' | 'differs'; title: string; detail: string }>;
  const pointsOf = (storeId: number, tone: ReviewTone): ReviewPoint[] =>
    pointRows.filter((row) => row.storeId === storeId && row.tone === tone).map(({ subject, mentions, detail }) => ({ subject, mentions, detail }));
  const examplesOf = (storeId: number, tone: ReviewTone): ReviewExample[] =>
    exampleRows.filter((row) => row.storeId === storeId && row.tone === tone).map(({ summary, excerpt }) => ({ summary, excerpt }));
  const found = (kind: 'all' | 'differs'): ReviewFinding[] => findingRows.filter((row) => row.kind === kind).map(({ title, detail }) => ({ title, detail }));
  const report: CustomerReviews = {
    throughOn: readRows.reduce<string | null>((latest, row) => (latest === null || row.throughOn > latest ? row.throughOn : latest), null),
    reviewsRead: readRows.reduce((sum, row) => sum + row.reviewsRead, 0),
    stores: readRows.map((row) => ({
      storeId: row.storeId,
      name: row.name,
      isHiPointe: row.isHiPointe === 1,
      reviewsRead: row.reviewsRead,
      positive: row.positive,
      negative: row.negative,
      namingStaff: row.namingStaff,
      praisedMost: row.praisedMost,
      complainedMost: row.complainedMost,
      lead: row.lead,
      praise: pointsOf(row.storeId, 'praise'),
      complaints: pointsOf(row.storeId, 'complaint'),
      praiseExamples: examplesOf(row.storeId, 'praise'),
      complaintExamples: examplesOf(row.storeId, 'complaint'),
    })),
    atEveryStore: found('all'),
    storeToStore: found('differs'),
  };
  return json(report);
}

