import { CONTACT_TEXT_FIELDS, LIMITS, type Contact, type ContactIdea } from '../shared/api';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import type { Session } from './sessions';
import { copyContact, findRecipient } from './sharing';

const MAX_BODY_CHARACTERS = 16384;
const PATH = /^\/api\/contacts(?:\/([1-9][0-9]{0,9})(?:\/(ideas|send)(?:\/([1-9][0-9]{0,9}))?)?)?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBSITE = /^https:\/\/[^\s]+$/;

type Body = Record<string, unknown>;

interface ContactRow extends Omit<Contact, 'kinds' | 'ideas'> {
  kinds: string;
}

interface IdeaRow extends ContactIdea {
  contactId: number;
}

async function readContacts(db: D1Database, session: Session, status = 200): Promise<Response> {
  const [contacts, ideas] = await db.batch([
    db
      .prepare(
        `SELECT id, name, role, organization, phone, email, website, address, other, note, kinds, copied_from AS copiedFrom, created_at AS createdAt, updated_at AS updatedAt
         FROM contacts WHERE owner_id = ?1 ORDER BY name COLLATE NOCASE, id`,
      )
      .bind(session.accountId),
    db
      .prepare(
        `SELECT contact_ideas.contact_id AS contactId, idea_cards.id AS id, idea_cards.title AS title
         FROM contact_ideas JOIN contacts ON contacts.id = contact_ideas.contact_id JOIN idea_cards ON idea_cards.id = contact_ideas.idea_id
         WHERE contacts.owner_id = ?1 ORDER BY idea_cards.title COLLATE NOCASE, idea_cards.id`,
      )
      .bind(session.accountId),
  ]);
  const all = (contacts!.results as unknown as ContactRow[]).map(
    (contact): Contact => ({
      ...contact,
      kinds: contact.kinds === '' ? [] : contact.kinds.split('\n'),
      ideas: (ideas!.results as unknown as IdeaRow[]).filter((idea) => idea.contactId === contact.id).map(({ contactId: _, ...idea }) => idea),
    }),
  );
  return json(all, status);
}

function readKinds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > LIMITS.kindsPerContact) return null;
  const kinds: string[] = [];
  for (const entry of value) {
    const kind = text(entry, LIMITS.contactKind);
    if (kind === null || kind.includes('\n')) return null;
    if (!kinds.some((kept) => kept.toLowerCase() === kind.toLowerCase())) kinds.push(kind);
  }
  return kinds;
}

interface Fields {
  name: string;
  texts: string[];
  note: string;
  kinds: string[];
}

function readFields(body: Body, current: ContactRow | null): Fields | null {
  const name = body.name === undefined && current !== null ? current.name : text(body.name, LIMITS.contactField);
  const texts = CONTACT_TEXT_FIELDS.map((field) => (body[field] === undefined ? (current?.[field] ?? '') : text(body[field], LIMITS.contactField, 0)));
  const note = body.note === undefined ? (current?.note ?? '') : text(body.note, LIMITS.contactNote, 0);
  const kinds = body.kinds === undefined ? (current === null || current.kinds === '' ? [] : current.kinds.split('\n')) : readKinds(body.kinds);
  if (name === null || texts.includes(null) || note === null || kinds === null) return null;
  const email = texts[CONTACT_TEXT_FIELDS.indexOf('email')]!;
  const website = texts[CONTACT_TEXT_FIELDS.indexOf('website')]!;
  if ((email !== '' && !EMAIL.test(email)) || (website !== '' && !WEBSITE.test(website))) return null;
  return { name, texts: texts as string[], note, kinds };
}

export async function contactsRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const contactId = match[1] === undefined ? null : Number(match[1]);
  const part = match[2] as 'ideas' | 'send' | undefined;
  const ideaId = match[3] === undefined ? null : Number(match[3]);
  const reading = method === 'GET' || method === 'HEAD';

  if (contactId === null) {
    if (reading) return readContacts(db, session);
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const fields = body === null ? null : readFields(body, null);
    if (fields === null) return badRequest();
    const owned = await db.prepare('SELECT COUNT(*) AS total FROM contacts WHERE owner_id = ?1').bind(session.accountId).first<{ total: number }>();
    if ((owned?.total ?? 0) >= LIMITS.contactsPerAccount) return limitReached();
    await db
      .prepare(
        `INSERT INTO contacts (owner_id, name, role, organization, phone, email, website, address, other, note, kinds, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)`,
      )
      .bind(session.accountId, fields.name, ...fields.texts, fields.note, fields.kinds.join('\n'), now)
      .run();
    return readContacts(db, session, 201);
  }

  const current = await db
    .prepare(
      `SELECT id, name, role, organization, phone, email, website, address, other, note, kinds, copied_from AS copiedFrom, created_at AS createdAt, updated_at AS updatedAt
       FROM contacts WHERE id = ?1 AND owner_id = ?2`,
    )
    .bind(contactId, session.accountId)
    .first<ContactRow>();
  if (current === null || reading) return notFound();
  if (part === 'send' && ideaId !== null) return notFound();
  const allowed = part === undefined ? ['PATCH', 'DELETE'] : ideaId === null ? ['POST'] : ['DELETE'];
  if (!allowed.includes(method)) return json({ error: 'method_not_allowed' }, 405, { Allow: allowed.join(', ') });
  const body = method === 'DELETE' ? null : await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (method !== 'DELETE' && body === null) return badRequest();

  if (part === 'send') {
    const recipient = await findRecipient(db, session.accountId, body!.accountId);
    if (recipient === null) return badRequest();
    return (await copyContact(db, contactId, recipient, session.displayName, now)) ? json({ to: recipient.name }, 201) : limitReached();
  }
  if (part === 'ideas' && method === 'POST') {
    const wanted = body!.ideaId;
    if (typeof wanted !== 'number' || !Number.isInteger(wanted) || wanted < 1) return badRequest();
    const idea = await db.prepare('SELECT id FROM idea_cards WHERE id = ?1').bind(wanted).first<{ id: number }>();
    if (idea === null) return notFound();
    await db.prepare('INSERT OR IGNORE INTO contact_ideas (contact_id, idea_id) VALUES (?1, ?2)').bind(contactId, wanted).run();
    return readContacts(db, session, 201);
  }
  if (part === 'ideas') {
    const result = await db.prepare('DELETE FROM contact_ideas WHERE contact_id = ?1 AND idea_id = ?2').bind(contactId, ideaId).run();
    return result.meta.changes === 1 ? readContacts(db, session) : notFound();
  }
  if (method === 'DELETE') {
    await db.prepare('DELETE FROM contacts WHERE id = ?1').bind(contactId).run();
    return readContacts(db, session);
  }
  const fields = readFields(body!, current);
  if (fields === null) return badRequest();
  await db
    .prepare(
      `UPDATE contacts SET name = ?2, role = ?3, organization = ?4, phone = ?5, email = ?6, website = ?7, address = ?8, other = ?9, note = ?10, kinds = ?11, updated_at = ?12
       WHERE id = ?1`,
    )
    .bind(contactId, fields.name, ...fields.texts, fields.note, fields.kinds.join('\n'), now)
    .run();
  return readContacts(db, session);
}
