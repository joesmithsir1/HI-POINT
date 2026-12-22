import { LIMITS, OWN_IDEAS_THEME, type IdeaCard, type IdeaDeck } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/idea-cards(?:\/([1-9][0-9]{0,9}))?$/;

interface CardRow extends Omit<IdeaCard, 'setAside'> {
  setAsideAt: number | null;
}

async function readDeck(db: D1Database): Promise<IdeaDeck> {
  const { results } = await db
    .prepare(
      `SELECT id, theme, title, idea, basis, rule, path, origin, added_by AS addedBy, set_aside_at AS setAsideAt, picture_id AS pictureId
       FROM idea_cards ORDER BY added_by IS NOT NULL, position, id`,
    )
    .all<CardRow>();
  const cards = results.map(({ setAsideAt, ...card }): IdeaCard => ({ ...card, setAside: setAsideAt !== null }));
  const themes = [...new Set(cards.filter((card) => card.addedBy === null).map((card) => card.theme)), OWN_IDEAS_THEME];
  return { themes: [...new Set(themes)], cards };
}

async function addCard(db: D1Database, session: Session, body: Record<string, unknown>, now: number): Promise<Response> {
  const title = text(body.title, LIMITS.ideaCardTitle);
  const idea = text(body.idea ?? '', LIMITS.ideaCardText, 0);
  const theme = text(body.theme, LIMITS.ideaCardTitle);
  if (title === null || idea === null || theme === null) return badRequest();
  const deck = await readDeck(db);
  if (!deck.themes.includes(theme)) return badRequest();
  if (deck.cards.length >= LIMITS.ideaCards) return limitReached();
  await db
    .prepare(
      `INSERT INTO idea_cards (position, theme, title, idea, added_by, created_at)
       VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM idea_cards), ?1, ?2, ?3, ?4, ?5)`,
    )
    .bind(theme, title, idea, session.displayName, now)
    .run();
  return json(await readDeck(db), 201);
}

export async function ideaCardsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const id = match[1] === undefined ? null : Number(match[1]);

  if (id === null) {
    if (method === 'GET' || method === 'HEAD') return json(await readDeck(db));
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    return body === null ? badRequest() : addCard(db, session, body, now);
  }

  if (method === 'PATCH') {
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body !== null && body.pictureId !== undefined && body.setAside === undefined) {
      const pictureId = body.pictureId;
      if (pictureId !== null && (typeof pictureId !== 'number' || !Number.isInteger(pictureId) || pictureId < 1)) return badRequest();
      if (pictureId !== null && (await db.prepare('SELECT id FROM pictures WHERE id = ?1 AND owner_id = ?2').bind(pictureId, session.accountId).first()) === null) return notFound();
      const result = await db.prepare('UPDATE idea_cards SET picture_id = ?2 WHERE id = ?1').bind(id, pictureId).run();
      return result.meta.changes === 1 ? json(await readDeck(db)) : notFound();
    }
    if (body === null || typeof body.setAside !== 'boolean' || body.pictureId !== undefined) return badRequest();
    const result = await db.prepare('UPDATE idea_cards SET set_aside_at = ?2 WHERE id = ?1').bind(id, body.setAside ? now : null).run();
    return result.meta.changes === 1 ? json(await readDeck(db)) : notFound();
  }
  if (method === 'DELETE') {
    const card = await db.prepare('SELECT added_by AS addedBy FROM idea_cards WHERE id = ?1').bind(id).first<{ addedBy: string | null }>();
    if (card === null) return notFound();
    if (card.addedBy === null) return json({ error: 'forbidden' }, 403);
    await db.prepare('DELETE FROM idea_cards WHERE id = ?1').bind(id).run();
    return json(await readDeck(db));
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
}
