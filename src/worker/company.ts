import { longDate } from '../shared/dates';
import { LIMITS, type CompanyChapter, type CompanyItem, type CompanyItemInput } from '../shared/api';
import { isIsoDate } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 16384;
const CHAPTER_PATH = /^\/api\/company\/chapters\/([a-z]{2,40})(\/items)?$/;
const ITEM_PATH = /^\/api\/company\/items\/([1-9][0-9]{0,9})$/;

interface ChapterRow {
  id: number;
  slug: string;
  title: string;
  point: string;
  kind: CompanyChapter['kind'];
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
}

interface ItemRow {
  id: number;
  chapterId: number;
  label: string;
  value: string;
  detail: string;
  source: string;
  happenedOn: string;
  headline: number;
  rowsTitle: string;
  updatedAt: number | null;
  updatedBy: string;
}

interface ListRow {
  itemId: number;
  name: string;
  place: string;
  note: string;
}

const CHAPTER_COLUMNS = 'id, slug, title, point, kind, as_of AS asOf, updated_at AS updatedAt, updated_by AS updatedBy';
const ITEM_COLUMNS = `id, chapter_id AS chapterId, label, value, detail, source, happened_on AS happenedOn, headline, rows_title AS rowsTitle,
  updated_at AS updatedAt, updated_by AS updatedBy`;

const GOOGLE_RATING = '{Google rating}';

interface GoogleRow {
  rating: number | null;
  reviews: number | null;
  readOn: string | null;
}

function ratingWords(row: GoogleRow | undefined): string {
  if (row === undefined || row.rating === null) return 'Not stated';
  return `${row.rating.toFixed(1)} stars from ${(row.reviews ?? 0).toLocaleString('en-US')} reviews${row.readOn === null ? '' : `, as of ${longDate(row.readOn)}`}`;
}

export async function readCompany(db: D1Database): Promise<Response> {
  const [chapters, items, rows, stores] = await db.batch([
    db.prepare(`SELECT ${CHAPTER_COLUMNS} FROM company_chapters ORDER BY position`),
    db.prepare(`SELECT ${ITEM_COLUMNS} FROM company_items WHERE removed_at IS NULL ORDER BY chapter_id, happened_on, position, id`),
    db.prepare('SELECT item_id AS itemId, name, place, note FROM company_item_rows ORDER BY item_id, position'),
    db.prepare('SELECT google_rating AS rating, google_review_count AS reviews, google_rating_on AS readOn FROM stores WHERE is_hi_pointe = 1'),
  ]);
  const google = ratingWords(stores?.results[0] as unknown as GoogleRow | undefined);
  const itemsById = new Map<number, CompanyItem>();
  const itemsByChapter = new Map<number, CompanyItem[]>();
  for (const { chapterId, headline, ...row } of (items?.results ?? []) as unknown as ItemRow[]) {
    const item: CompanyItem = { ...row, value: row.value.replace(GOOGLE_RATING, google), headline: headline === 1, rows: [] };
    itemsById.set(item.id, item);
    itemsByChapter.set(chapterId, [...(itemsByChapter.get(chapterId) ?? []), item]);
  }
  for (const { itemId, ...row } of (rows?.results ?? []) as unknown as ListRow[]) itemsById.get(itemId)?.rows.push(row);
  const result: CompanyChapter[] = ((chapters?.results ?? []) as unknown as ChapterRow[]).map(({ id, ...chapter }) => ({
    ...chapter,
    items: itemsByChapter.get(id) ?? [],
  }));
  return json(result);
}

function readItemInput(body: Record<string, unknown>, kind: CompanyChapter['kind']): CompanyItemInput | null {
  const label = text(body.label, LIMITS.companyLabel);
  const value = text(body.value, LIMITS.companyValue);
  const detail = text(body.detail, LIMITS.companyDetail, 0);
  const source = text(body.source, LIMITS.companySource, 0);
  const happenedOn = kind === 'timeline' ? (typeof body.happenedOn === 'string' && isIsoDate(body.happenedOn) ? body.happenedOn : null) : '';
  if (label === null || value === null || detail === null || source === null || happenedOn === null) return null;
  return { label, value, detail, source, happenedOn };
}

function recordChange(db: D1Database, session: Session, now: number, target: 'chapter' | 'item', targetId: number, action: 'add' | 'edit' | 'remove', before: unknown): D1PreparedStatement {
  return db
    .prepare('INSERT INTO company_changes (changed_at, changed_by, account_id, target, target_id, action, before) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(now, session.displayName, session.accountId, target, targetId, action, JSON.stringify(before));
}

async function findItem(db: D1Database, id: number): Promise<(ItemRow & { kind: CompanyChapter['kind'] }) | null> {
  return db
    .prepare(
      `SELECT company_items.id AS id, chapter_id AS chapterId, label, value, detail, source, happened_on AS happenedOn, headline, rows_title AS rowsTitle,
              company_items.updated_at AS updatedAt, company_items.updated_by AS updatedBy, company_chapters.kind AS kind
       FROM company_items JOIN company_chapters ON company_chapters.id = company_items.chapter_id
       WHERE company_items.id = ?1 AND company_items.removed_at IS NULL`,
    )
    .bind(id)
    .first<ItemRow & { kind: CompanyChapter['kind'] }>();
}

export async function writeCompany(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const method = request.method;
  const chapterPath = CHAPTER_PATH.exec(path);
  const itemPath = ITEM_PATH.exec(path);
  if (chapterPath === null && itemPath === null) return notFound();

  if (itemPath !== null && method === 'DELETE') {
    const item = await findItem(db, Number(itemPath[1]));
    if (item === null) return notFound();
    await db.batch([
      recordChange(db, session, now, 'item', item.id, 'remove', item),
      db.prepare('UPDATE company_items SET removed_at = ?2, updated_at = ?2, updated_by = ?3 WHERE id = ?1').bind(item.id, now, session.displayName),
    ]);
    return readCompany(db);
  }

  const expected = chapterPath !== null && chapterPath[2] !== undefined ? 'POST' : 'PATCH';
  if (method !== expected) return json({ error: 'method_not_allowed' }, 405, { Allow: itemPath !== null ? 'PATCH, DELETE' : expected });
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return badRequest();

  if (itemPath !== null) {
    const item = await findItem(db, Number(itemPath[1]));
    if (item === null) return notFound();
    const input = readItemInput(body, item.kind);
    if (input === null) return badRequest();
    await db.batch([
      recordChange(db, session, now, 'item', item.id, 'edit', item),
      db
        .prepare('UPDATE company_items SET label = ?2, value = ?3, detail = ?4, source = ?5, happened_on = ?6, updated_at = ?7, updated_by = ?8 WHERE id = ?1')
        .bind(item.id, input.label, input.value, input.detail, input.source, input.happenedOn, now, session.displayName),
    ]);
    return readCompany(db);
  }

  const chapter = await db.prepare(`SELECT ${CHAPTER_COLUMNS} FROM company_chapters WHERE slug = ?1`).bind(chapterPath![1]).first<ChapterRow>();
  if (chapter === null) return notFound();

  if (chapterPath![2] === undefined) {
    const point = text(body.point, LIMITS.companyPoint);
    if (point === null) return badRequest();
    await db.batch([
      recordChange(db, session, now, 'chapter', chapter.id, 'edit', chapter),
      db.prepare('UPDATE company_chapters SET point = ?2, updated_at = ?3, updated_by = ?4 WHERE id = ?1').bind(chapter.id, point, now, session.displayName),
    ]);
    return readCompany(db);
  }

  const input = readItemInput(body, chapter.kind);
  if (input === null) return badRequest();
  const placed = await db
    .prepare('SELECT COUNT(*) AS total, COALESCE(MAX(position), 0) AS last FROM company_items WHERE chapter_id = ?1')
    .bind(chapter.id)
    .first<{ total: number; last: number }>();
  if ((placed?.total ?? 0) >= LIMITS.companyItemsPerChapter) return limitReached();
  const added = await db
    .prepare(
      `INSERT INTO company_items (chapter_id, position, label, value, detail, source, happened_on, headline, rows_title, updated_at, updated_by)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, '', ?8, ?9) RETURNING id`,
    )
    .bind(chapter.id, (placed?.last ?? 0) + 1, input.label, input.value, input.detail, input.source, input.happenedOn, now, session.displayName)
    .first<{ id: number }>();
  await recordChange(db, session, now, 'item', added!.id, 'add', {}).run();
  return readCompany(db);
}
