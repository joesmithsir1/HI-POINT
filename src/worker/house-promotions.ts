import { HOUSE_PROMOTION_KINDS, LIMITS, type HousePromotion, type HousePromotionInput, type HousePromotionKind, type HousePromotionRule } from '../shared/api';
import { isClockTime } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import { answersChanged } from './saved-answers';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/house-promotions(?:\/([1-9][0-9]{0,9}))?$/;
const DAYS = /^[0-6]{0,7}$/;
const COLUMNS = `id, kind, name, gives, days, starts_at AS startsAt, ends_at AS endsAt, who, rules, source, as_of AS asOf,
  updated_at AS updatedAt, updated_by AS updatedBy`;

export async function readHousePromotions(db: D1Database, status = 200): Promise<Response> {
  const [promotions, rules] = await db.batch([
    db.prepare(`SELECT ${COLUMNS} FROM house_promotions WHERE removed_at IS NULL ORDER BY position, id`),
    db.prepare('SELECT id, rule, source, as_of AS asOf FROM house_promotion_rules ORDER BY position, id'),
  ]);
  return json({ promotions: (promotions?.results ?? []) as HousePromotion[], rules: (rules?.results ?? []) as HousePromotionRule[] }, status);
}

export function orderedDays(value: string): string | null {
  if (!DAYS.test(value)) return null;
  const days = [...new Set(value)].sort().join('');
  return days === value ? days : null;
}

function readInput(body: Record<string, unknown>): HousePromotionInput | null {
  const kind = HOUSE_PROMOTION_KINDS.find((candidate) => candidate === body.kind) as HousePromotionKind | undefined;
  const name = text(body.name, LIMITS.promotionName);
  const gives = text(body.gives, LIMITS.promotionGives);
  const who = text(body.who, LIMITS.promotionWho, 0);
  const rules = text(body.rules, LIMITS.promotionRules, 0);
  const source = text(body.source, LIMITS.companySource, 0);
  const days = typeof body.days === 'string' ? orderedDays(body.days) : null;
  const startsAt = body.startsAt === '' || (typeof body.startsAt === 'string' && isClockTime(body.startsAt)) ? (body.startsAt as string) : null;
  const endsAt = body.endsAt === '' || (typeof body.endsAt === 'string' && isClockTime(body.endsAt)) ? (body.endsAt as string) : null;
  if (kind === undefined || name === null || gives === null || who === null || rules === null || source === null) return null;
  if (days === null || startsAt === null || endsAt === null) return null;
  if ((startsAt === '') !== (endsAt === '') || (startsAt !== '' && endsAt <= startsAt)) return null;
  if (startsAt !== '' && days === '') return null;
  return { kind, name, gives, days, startsAt, endsAt, who, rules, source };
}

function recordChange(db: D1Database, session: Session, now: number, promotionId: number, action: 'add' | 'edit' | 'remove', before: unknown): D1PreparedStatement {
  return db
    .prepare('INSERT INTO house_promotion_changes (changed_at, changed_by, account_id, promotion_id, action, before) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now, session.displayName, session.accountId, promotionId, action, JSON.stringify(before));
}

export async function housePromotionsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const id = match[1] === undefined ? null : Number(match[1]);

  if (id === null) {
    if (method === 'GET' || method === 'HEAD') return readHousePromotions(db);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const input = body === null ? null : readInput(body);
    if (input === null) return badRequest();
    const placed = await db
      .prepare('SELECT COUNT(*) AS total, COALESCE(MAX(position), 0) AS last FROM house_promotions WHERE removed_at IS NULL')
      .first<{ total: number; last: number }>();
    if ((placed?.total ?? 0) >= LIMITS.housePromotions) return limitReached();
    const added = await db
      .prepare(
        `INSERT INTO house_promotions (position, kind, name, gives, days, starts_at, ends_at, who, rules, source, as_of, updated_at, updated_by)
         VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM house_promotions), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, '', ?10, ?11) RETURNING id`,
      )
      .bind(input.kind, input.name, input.gives, input.days, input.startsAt, input.endsAt, input.who, input.rules, input.source, now, session.displayName)
      .first<{ id: number }>();
    await db.batch([recordChange(db, session, now, added!.id, 'add', {}), answersChanged(db)]);
    return readHousePromotions(db, 201);
  }

  if (method !== 'PATCH' && method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const existing = await db.prepare(`SELECT ${COLUMNS} FROM house_promotions WHERE id = ?1 AND removed_at IS NULL`).bind(id).first<HousePromotion>();
  if (existing === null) return notFound();

  if (method === 'DELETE') {
    await db.batch([
      recordChange(db, session, now, id, 'remove', existing),
      db.prepare('UPDATE house_promotions SET removed_at = ?2, updated_at = ?2, updated_by = ?3 WHERE id = ?1').bind(id, now, session.displayName),
      answersChanged(db),
    ]);
    return readHousePromotions(db);
  }

  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  const input = body === null ? null : readInput(body);
  if (input === null) return badRequest();
  await db.batch([
    recordChange(db, session, now, id, 'edit', existing),
    db
      .prepare(
        `UPDATE house_promotions SET kind = ?2, name = ?3, gives = ?4, days = ?5, starts_at = ?6, ends_at = ?7, who = ?8, rules = ?9, source = ?10,
           updated_at = ?11, updated_by = ?12 WHERE id = ?1`,
      )
      .bind(id, input.kind, input.name, input.gives, input.days, input.startsAt, input.endsAt, input.who, input.rules, input.source, now, session.displayName),
    answersChanged(db),
  ]);
  return readHousePromotions(db);
}
