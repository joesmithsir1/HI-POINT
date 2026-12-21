import { LIMITS, type CrosswordBoard, type CrosswordGame, type CrosswordGameDetail } from '../shared/api';
import { OPEN_RULES, checkBoard, clean, linesOf, rulesOf, type CrosswordLine, type CrosswordRules, type WordLookups } from '../shared/crossword';
import { BLOCKED, RHYMES } from './crossword-words';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, removed, text } from './input';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 8192;
const PATH = /^\/api\/crossword(?:\/(check|games|boards)(?:\/([1-9][0-9]{0,9})(?:\/(boards))?)?)?$/;
const GAME_COLUMNS = `crossword_games.id AS id, title, theme, rules, closed_at AS closedAt, created_by AS createdBy, created_at AS createdAt,
  (SELECT COUNT(*) FROM crossword_boards WHERE crossword_boards.game_id = crossword_games.id) AS boards`;

export function rhymeOf(word: string): string | null {
  let low = 0;
  let high = RHYMES.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const start = middle === 0 ? 0 : RHYMES.lastIndexOf('\n', middle - 1) + 1;
    const end = RHYMES.indexOf('\n', start);
    const line = RHYMES.slice(start, end === -1 ? RHYMES.length : end);
    const space = line.indexOf(' ');
    const found = line.slice(0, space);
    if (found === word) return line.slice(space + 1);
    if (found < word) low = end === -1 ? RHYMES.length : end + 1;
    else high = start;
  }
  return null;
}

export const WORDS: WordLookups = { blocked: (word) => BLOCKED.has(word), rhyme: rhymeOf };

type GameRow = Omit<CrosswordGame, 'rules'> & { rules: string };
type BoardRow = Omit<CrosswordBoard, 'lines'> & { lines: string };

function gameOf(row: GameRow): CrosswordGame {
  return { ...row, rules: rulesOf(JSON.parse(row.rules)) ?? OPEN_RULES };
}

async function readGames(db: D1Database, status = 200): Promise<Response> {
  const rows = await db.prepare(`SELECT ${GAME_COLUMNS} FROM crossword_games ORDER BY closed_at IS NOT NULL, created_at DESC, id DESC`).all<GameRow>();
  return json({ games: rows.results.map(gameOf) }, status);
}

async function readGame(db: D1Database, id: number, status = 200): Promise<Response> {
  const [game, boards] = await db.batch([
    db.prepare(`SELECT ${GAME_COLUMNS} FROM crossword_games WHERE id = ?1`).bind(id),
    db.prepare('SELECT id, game_id AS gameId, lines, player, added_by AS addedBy, added_at AS addedAt FROM crossword_boards WHERE game_id = ?1 ORDER BY added_at DESC, id DESC').bind(id),
  ]);
  const row = (game?.results ?? [])[0] as GameRow | undefined;
  if (row === undefined) return notFound();
  const detail: CrosswordGameDetail = {
    game: gameOf(row),
    boards: ((boards?.results ?? []) as BoardRow[]).map((board) => ({ ...board, lines: linesOf(JSON.parse(board.lines)) ?? [] })),
  };
  return json(detail, status);
}

function gameInput(body: Record<string, unknown>): { title: string; theme: string; rules: CrosswordRules } | null {
  const title = text(body.title, LIMITS.title);
  const theme = text(body.theme, LIMITS.crosswordTheme, 0);
  const rules = rulesOf(body.rules);
  return title === null || theme === null || rules === null ? null : { title, theme, rules };
}

function boardOf(body: Record<string, unknown>): { lines: CrosswordLine[]; player: string } | null {
  const lines = linesOf(body.lines);
  const player = typeof body.player === 'string' ? body.player.trim() : null;
  return lines === null || player === null ? null : { lines: lines.map((line) => ({ text: clean(line.text), at: line.at })), player };
}

export async function crosswordRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const [, part, idText, boards] = match;
  const id = idText === undefined ? null : Number(idText);
  const method = request.method;
  const read = method === 'GET' || method === 'HEAD';

  if (part === undefined) return read ? readGames(db) : json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });

  if (part === 'check') {
    if (method !== 'POST' || id !== null) return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const board = body === null ? null : boardOf(body);
    const rules = body === null ? null : body.rules === undefined ? OPEN_RULES : rulesOf(body.rules);
    if (board === null || rules === null) return badRequest();
    return json({ problems: checkBoard(board.lines, rules, board.player, WORDS) });
  }

  if (part === 'boards') {
    if (id === null || boards !== undefined) return notFound();
    if (method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'DELETE' });
    const board = await db.prepare('SELECT game_id AS gameId FROM crossword_boards WHERE id = ?1').bind(id).first<{ gameId: number }>();
    if (board === null) return notFound();
    await db.prepare('DELETE FROM crossword_boards WHERE id = ?1').bind(id).run();
    return removed();
  }

  if (id === null) {
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const input = body === null ? null : gameInput(body);
    if (input === null) return badRequest();
    const count = await db.prepare('SELECT COUNT(*) AS total FROM crossword_games').first<{ total: number }>();
    if ((count?.total ?? 0) >= LIMITS.crosswordGames) return limitReached();
    const added = await db
      .prepare('INSERT INTO crossword_games (title, theme, rules, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id')
      .bind(input.title, input.theme, JSON.stringify(input.rules), session.displayName, now)
      .first<{ id: number }>();
    return readGame(db, added!.id, 201);
  }

  if (boards === undefined) {
    if (read) return readGame(db, id);
    if (method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, PATCH' });
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    const input = body === null ? null : gameInput(body);
    if (input === null || typeof body!.closed !== 'boolean') return badRequest();
    const changed = await db
      .prepare('UPDATE crossword_games SET title = ?2, theme = ?3, rules = ?4, closed_at = CASE WHEN ?5 THEN COALESCE(closed_at, ?6) ELSE NULL END WHERE id = ?1')
      .bind(id, input.title, input.theme, JSON.stringify(input.rules), body!.closed ? 1 : 0, now)
      .run();
    return changed.meta.changes === 1 ? readGame(db, id) : notFound();
  }

  if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  const board = body === null ? null : boardOf(body);
  if (board === null) return badRequest();
  const game = await db.prepare(`SELECT ${GAME_COLUMNS} FROM crossword_games WHERE id = ?1`).bind(id).first<GameRow>();
  if (game === null) return notFound();
  if (game.closedAt !== null) return json({ error: 'closed' }, 409);
  if (game.boards >= LIMITS.crosswordBoards) return limitReached();
  const problems = checkBoard(board.lines, gameOf(game).rules, board.player, WORDS);
  if (problems.length > 0) return json({ error: 'problems', problems }, 422);
  await db
    .prepare('INSERT INTO crossword_boards (game_id, lines, player, added_by, added_at) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(id, JSON.stringify(board.lines), board.player, session.displayName, now)
    .run();
  return readGame(db, id, 201);
}

