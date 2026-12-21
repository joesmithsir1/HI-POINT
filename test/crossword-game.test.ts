import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CrosswordGameDetail, CrosswordGames } from '../src/shared/api';
import { OPEN_RULES, blockedWords, checkBoard, crossings, layout, linesOf, placed, rulesOf, rulesSummary, type CrosswordLine, type CrosswordRules, type WordLookups } from '../src/shared/crossword';
import { WORDS, rhymeOf } from '../src/worker/crossword';
import { BLANK_LINES, crossingNote, edited, ruleProblem, shifted, wallBoard } from '../web/app/crossword-game';
import { clearTables, openLocalDatabase, type LocalDatabase } from './support/local-database';
import { addAccount, createSite, sessionToken, write, type TestSite } from './support/site';

const SEEDED: CrosswordLine[] = [
  { text: 'technically', at: 3 },
  { text: 'the highest', at: 5 },
  { text: 'pointe', at: 0 },
  { text: 'in st louis...', at: 7 },
  { text: 'its', at: 0 },
  { text: 'not', at: 0 },
  { text: 'a contest...', at: 5 },
  { text: 'but we win', at: 5 },
];
const SOUNDS: Record<string, string> = { dickers: 'ERZ', hat: 'AT', cat: 'AT', bat: 'AT', hi: 'AY', sky: 'AY', high: 'AY', pie: 'AY', tie: 'AY', win: 'IN', in: 'IN' };
const FAKE: WordLookups = { blocked: (word) => ['badword', 'dick', 'asses'].includes(word), rhyme: (word) => SOUNDS[word] ?? null };
const rules = (change: Partial<CrosswordRules>): CrosswordRules => ({ ...OPEN_RULES, ...change });
const board = (...texts: string[]): CrosswordLine[] => texts.map((text, index) => ({ text, at: placed(text, index, -1) }));
const messages = (lines: CrosswordLine[], set: CrosswordRules, player = '', words = FAKE): string[] => checkBoard(lines, set, player, words).map((problem) => problem.message);
const RHYMING = board('hat', 'i hi', 'p cat', 'o sky', 'i bat', 'n tie', 't cat', 'e pie');

describe('the crossword board', () => {
  it('lines up every line on its HIPOINTE letter', () => {
    const { rows, column, width } = layout(SEEDED);
    expect(column).toBe(7);
    expect(rows.map((row) => row.offset)).toEqual([4, 2, 7, 0, 7, 7, 2, 2]);
    expect(rows.map((row, index) => row.cells[column - row.offset]!.toUpperCase()).join('')).toBe('HIPOINTE');
    expect(width).toBe(15);
    expect(layout([{ text: 'blue', at: -1 }, { text: 'hi', at: 1 }]).rows.map((row) => row.offset)).toEqual([0, 0]);
    expect(crossings('Pepper pot', 2)).toEqual([0, 2, 3, 7]);
    expect(placed('pepper pot', 2, 3)).toBe(3);
    expect(placed('pepper pot', 2, 5)).toBe(0);
    expect(placed('none here', 2, 0)).toBe(-1);
  });

  it('passes the opening-screen board with no rules', () => {
    expect(messages(SEEDED, OPEN_RULES)).toEqual([]);
  });

  it('names each line that is empty, too long, uses other characters or misses its letter', () => {
    const lines = [...SEEDED];
    lines[0] = { text: '', at: -1 };
    lines[1] = { text: 'this line is far too long i think', at: 6 };
    lines[2] = { text: 'p#int', at: 0 };
    lines[3] = { text: 'blue', at: -1 };
    expect(messages(lines, OPEN_RULES)).toEqual([
      'Line 1 (H) is empty.',
      'Line 2 (I) is longer than 20 squares.',
      "Line 3 (P) can use letters, numbers, spaces and . , ' ! ? & : - only.",
      'Line 4 (O) must cross HIPOINTE on a letter O.',
    ]);
    const edge = [...SEEDED];
    edge[0] = { text: 'h'.repeat(20), at: 0 };
    edge[1] = { text: 'i'.repeat(21), at: 0 };
    edge[2] = { text: 'pop', at: 1 };
    expect(messages(edge, OPEN_RULES)).toEqual(['Line 2 (I) is longer than 20 squares.', 'Line 3 (P) must cross HIPOINTE on a letter P.']);
    expect(messages(SEEDED.slice(0, 7), OPEN_RULES)).toEqual(['The board needs 8 lines, one for each letter of HIPOINTE.']);
  });

  it('holds each rule that is set, and only those', () => {
    expect(messages(SEEDED, rules({ maxLetters: 10 }))).toEqual(['Line 1 (H) has 11 letters. The most allowed is 10.']);
    expect(messages(SEEDED, rules({ maxLetters: 11 }))).toEqual([]);
    expect(messages(SEEDED, rules({ minWords: 2 })).length).toBe(4);
    expect(messages(SEEDED, rules({ maxWords: 2 }))).toEqual(['Line 4 (O) has 3 words. The most allowed is 2.', 'Line 8 (E) has 3 words. The most allowed is 2.']);
    expect(messages(SEEDED, rules({ minWords: 1, maxWords: 3 }))).toEqual([]);
    expect(messages(board('hi', 'hi', 'p', 'o', 'i', 'n', 't', 'e e'), rules({ noRepeatWords: true }))).toEqual(['Line 2 (I) repeats "hi" from line 1 (h).', 'Line 8 (E) uses "e" twice.']);
    expect(messages(SEEDED, rules({ noRepeatLetters: true }))).toEqual(['Line 1 (H): "technically" uses a letter twice.', 'Line 2 (I): "highest" uses a letter twice.', 'Line 7 (T): "contest" uses a letter twice.']);
  });

  it('blocks a word that is not allowed however it is spelled, and leaves ordinary words', () => {
    const block = (text: string): string[] => blockedWords(text, FAKE);
    expect(block('a b4dw0rd here')).toEqual(['badword']);
    expect(block('b a d w o r d')).toEqual(['badword']);
    expect(block('ba dword')).toEqual(['badword']);
    expect(block('dicks')).toEqual(['dicks']);
    expect(block('assess the class')).toEqual([]);
    expect(block('dicker')).toEqual(['dicker']);
    expect(block('dickers')).toEqual([]);
    expect(block('go b a d w o r d now')).toEqual(['badword']);
    expect(block('hat')).toEqual([]);
    expect(messages(board('h', 'i', 'p', 'o', 'i', 'n', 't', 'e badword'), OPEN_RULES)).toEqual(['Line 8 (E) has a word that is not allowed.']);
    expect(messages(SEEDED, OPEN_RULES, 'badword')).toEqual(['The name has a word that is not allowed.']);
    expect(messages(SEEDED, OPEN_RULES, 'x'.repeat(41))).toEqual(['The name is longer than 40 characters.']);
  });

  it('checks the line endings for the rhyme scheme chosen', () => {
    expect(messages(RHYMING, rules({ rhyme: 'alternate' }))).toEqual([]);
    expect(messages(RHYMING, rules({ rhyme: 'pairs' }))).toEqual([
      '"hi" at the end of line 2 (i) does not rhyme with "hat" at the end of line 1 (h).',
      '"sky" at the end of line 4 (o) does not rhyme with "cat" at the end of line 3 (p).',
      '"tie" at the end of line 6 (n) does not rhyme with "bat" at the end of line 5 (i).',
      '"pie" at the end of line 8 (e) does not rhyme with "cat" at the end of line 7 (t).',
    ]);
    expect(messages(board('hat', 'i hi', 'p cat', 'o sky', 'i bat', 'n tie', 't cat', 'e hat'), rules({ rhyme: 'alternate' }))).toEqual(['"hat" at the end of line 8 (e) does not rhyme with "tie" at the end of line 6 (n).']);
    expect(messages(board('hat', 'i hi', 'p cat', 'o sky', 'i bat', 'n tie', 'tat', 'e pie'), rules({ rhyme: 'alternate' }))).toEqual(['"tat" is not in the rhyming dictionary, so line 7 (t) cannot be checked for a rhyme.']);
    expect(messages(board('hat', 'i hi', 'p cat', 'o sky', 'i bat', 'n tie', 't cat', 'e pie'), rules({ rhyme: 'alternate' }), '', { ...FAKE, rhyme: (word) => (word === 'bat' ? null : FAKE.rhyme(word)) })).toEqual(['"bat" is not in the rhyming dictionary, so line 5 (i) cannot be checked for a rhyme.']);
    const same = board('hat', 'i hat', 'p', 'o', 'i', 'n', 't', 'e');
    expect(messages(same, rules({ rhyme: 'pairs' }))[0]).toBe('Line 2 (I) ends on "hat", the same word as line 1 (h). A rhyme needs a different word.');
    expect(messages(board('hi', 'i sky', 'pie', 'o high', 'i tie', 'n sky', 'tie', 'e pie'), rules({ rhyme: 'all' }))).toEqual([]);
    expect(messages(board('hi', 'i sky', 'pie', 'o high', 'i tie', 'n sky', 'tie', 'e win'), rules({ rhyme: 'all' }))).toEqual(['"win" at the end of line 8 (e) does not rhyme with "hi" at the end of line 1 (h).']);
  });

  it('reads rules and lines only in their exact form', () => {
    expect(rulesOf(OPEN_RULES)).toEqual(OPEN_RULES);
    expect(rulesOf({ ...OPEN_RULES, maxLetters: 21 })).toBeNull();
    expect(rulesOf({ ...OPEN_RULES, minWords: 4, maxWords: 3 })).toBeNull();
    expect(rulesOf({ ...OPEN_RULES, rhyme: 'limerick' })).toBeNull();
    expect(rulesOf({ ...OPEN_RULES, noRepeatWords: 'yes' })).toBeNull();
    expect(rulesOf([])).toBeNull();
    expect(linesOf(SEEDED)).toEqual(SEEDED);
    expect(linesOf(SEEDED.slice(1))).toBeNull();
    expect(linesOf(SEEDED.map((line) => ({ ...line, at: 1.5 })))).toBeNull();
    expect(rulesSummary(rules({ maxLetters: 9, minWords: 2, maxWords: 2, noRepeatWords: true, noRepeatLetters: true, rhyme: 'pairs' }))).toEqual([
      'At most 9 letters on each line',
      '2 words on each line',
      'No word used twice',
      'No word uses a letter twice',
      'Lines rhyme in pairs: 1 and 2, 3 and 4, 5 and 6, 7 and 8',
    ]);
    expect(rulesSummary(rules({ minWords: 1 }))).toEqual(['At least 1 word on each line']);
    expect(rulesSummary(rules({ maxWords: 3 }))).toEqual(['At most 3 words on each line']);
    expect(rulesSummary(rules({ minWords: 1, maxWords: 3 }))).toEqual(['1 to 3 words on each line']);
  });

  it('moves the crossing between the letters a line has, and keeps it when the line grows', () => {
    let lines = edited(BLANK_LINES, 2, 'pepper pot');
    expect(lines[2]).toEqual({ text: 'pepper pot', at: 0 });
    lines = shifted(lines, 2, 1);
    expect(lines[2]!.at).toBe(2);
    expect(crossingNote(lines[2]!, 2)).toBe('Crosses on P number 2 of 4');
    lines = shifted(lines, 2, -1);
    lines = shifted(lines, 2, -1);
    expect(lines[2]!.at).toBe(7);
    lines = edited(lines, 2, 'pepper pots');
    expect(lines[2]!.at).toBe(7);
    expect(edited(lines, 2, 'x'.repeat(30))[2]).toEqual({ text: 'x'.repeat(20), at: -1 });
    expect(shifted(edited(BLANK_LINES, 0, 'hat'), 0, 1)[0]!.at).toBe(0);
    expect(shifted(BLANK_LINES, 0, 1)[0]).toEqual({ text: '', at: -1 });
    expect(crossingNote({ text: 'hat', at: 0 }, 0)).toBe('');
    expect(wallBoard([], 3)).toBeNull();
    expect(ruleProblem(OPEN_RULES, ' ')).toBe('Give the game a name.');
    expect(ruleProblem(rules({ minWords: 3, maxWords: 2 }), 'Spring')).toBe('The fewest words cannot be more than the most words.');
    expect(ruleProblem(OPEN_RULES, 'Spring')).toBe('');
  });
});

describe('the word lists', () => {
  it('finds a rhyme sound for dictionary words, the same for words that rhyme', () => {
    expect(rhymeOf('cat')).not.toBeNull();
    expect(rhymeOf('cat')).toBe(rhymeOf('hat'));
    expect(rhymeOf('win')).toBe(rhymeOf('in'));
    expect(rhymeOf('high')).toBe(rhymeOf('sky'));
    expect(rhymeOf('cat')).not.toBe(rhymeOf('sky'));
    expect(rhymeOf('a')).not.toBeNull();
    expect(rhymeOf('zywicki')).not.toBeNull();
    expect(rhymeOf('qqqzzz')).toBeNull();
    expect(rhymeOf('')).toBeNull();
  });

  it('blocks profanity and leaves cannabis and everyday words alone', () => {
    for (const word of ['weed', 'pot', 'hemp', 'ganja', 'toke', 'gay', 'hell', 'damn', 'assess', 'class', 'cocktail', 'scunthorpe']) expect(blockedWords(word, WORDS), word).toEqual([]);
    for (const word of ['fuck', 'sh1t', 'b i t c h', 'f u c k', 'motherfucker', 'shits']) expect(blockedWords(word, WORDS), word).not.toEqual([]);
  });
});

describe('the crossword on the site', () => {
  let database: LocalDatabase;
  let site: TestSite;
  let token: string;
  const send = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => site.signedIn(token, path, write(method, body));

  beforeAll(async () => {
    database = await openLocalDatabase();
    await clearTables(database.db);
    await database.db.batch([database.db.prepare('DELETE FROM crossword_boards WHERE game_id <> 1'), database.db.prepare('DELETE FROM crossword_games WHERE id <> 1')]);
    site = createSite(database.db);
    await addAccount(database.db, 'gm', 'correct-horse-battery');
    token = sessionToken(await site.signIn('gm', 'correct-horse-battery'));
  });

  afterAll(async () => {
    await database.close();
  });

  it('starts with the opening-screen crossword as the first board', async () => {
    const games = (await (await site.signedIn(token, '/api/crossword')).json()) as CrosswordGames;
    expect(games.games.map((game) => [game.title, game.boards, game.rules])).toEqual([['The Hi-Pointe crossword', 1, OPEN_RULES]]);
    const detail = (await (await site.signedIn(token, '/api/crossword/games/1')).json()) as CrosswordGameDetail;
    expect(detail.boards[0]!.lines).toEqual(SEEDED);
  });

  it('checks a board without saving it', async () => {
    const lines = [...SEEDED];
    lines[7] = { text: 'e fuck', at: 0 };
    const checked = await send('POST', '/api/crossword/check', { lines, player: '', rules: rules({ maxWords: 2 }) });
    expect(((await checked.json()) as { problems: Array<{ message: string }> }).problems.map((problem) => problem.message)).toEqual(['Line 4 (O) has 3 words. The most allowed is 2.', 'Line 8 (E) has a word that is not allowed.']);
    expect((await send('POST', '/api/crossword/check', { lines: lines.slice(1), player: '' })).status).toBe(400);
    expect((await send('POST', '/api/crossword/check', { lines, player: '', rules: { rhyme: 'pairs' } })).status).toBe(400);
  });

  it('starts a game, saves boards that follow its rules, and refuses the rest', async () => {
    const created = await send('POST', '/api/crossword/games', { title: 'Spring hook', theme: 'A song hook about spring', rules: rules({ rhyme: 'alternate', maxWords: 3 }) });
    expect(created.status).toBe(201);
    const game = ((await created.json()) as CrosswordGameDetail).game;
    expect(game).toMatchObject({ title: 'Spring hook', theme: 'A song hook about spring', closedAt: null, createdBy: 'Name of gm', boards: 0 });
    const real = board('hat', 'i hi', 'p cat', 'o sky', 'i bat', 'n high', 't hat', 'e pie');
    const refused = await send('POST', `/api/crossword/games/${game.id}/boards`, { lines: SEEDED, player: '' });
    expect(refused.status).toBe(422);
    expect(((await refused.json()) as { problems: unknown[] }).problems.length).toBeGreaterThan(0);
    const saved = await send('POST', `/api/crossword/games/${game.id}/boards`, { lines: real, player: 'Maya' });
    expect(saved.status).toBe(201);
    const detail = (await saved.json()) as CrosswordGameDetail;
    expect(detail.boards.map((entry) => [entry.player, entry.addedBy, entry.lines])).toEqual([['Maya', 'Name of gm', real]]);
    expect((await send('POST', `/api/crossword/games/${game.id}/boards`, { lines: real, player: 'b1tch' })).status).toBe(422);

    const closed = await send('PATCH', `/api/crossword/games/${game.id}`, { title: 'Spring hook', theme: '', rules: rules({}), closed: true });
    expect(((await closed.json()) as CrosswordGameDetail).game.closedAt).not.toBeNull();
    expect((await send('POST', `/api/crossword/games/${game.id}/boards`, { lines: real, player: '' })).status).toBe(409);
    const reopened = await send('PATCH', `/api/crossword/games/${game.id}`, { title: 'Spring hook', theme: '', rules: rules({}), closed: false });
    expect(((await reopened.json()) as CrosswordGameDetail).game).toMatchObject({ closedAt: null, theme: '', rules: OPEN_RULES, boards: 1 });

    expect((await send('PATCH', `/api/crossword/games/${game.id}`, { title: '', theme: '', rules: rules({}), closed: false })).status).toBe(400);
    expect((await send('PATCH', `/api/crossword/games/${game.id}`, { title: 'x', theme: '', rules: rules({}) })).status).toBe(400);
    expect((await send('PATCH', '/api/crossword/games/9999', { title: 'x', theme: '', rules: rules({}), closed: false })).status).toBe(404);
    expect((await send('POST', '/api/crossword/games/9999/boards', { lines: real, player: '' })).status).toBe(404);
    expect((await send('POST', '/api/crossword/games', { title: 'x', theme: 't'.repeat(201), rules: rules({}) })).status).toBe(400);

    expect((await send('DELETE', `/api/crossword/boards/${detail.boards[0]!.id}`)).status).toBe(204);
    expect((await send('DELETE', `/api/crossword/boards/${detail.boards[0]!.id}`)).status).toBe(404);
    expect((await send('DELETE', `/api/crossword/games/${game.id}`)).status).toBe(405);
    expect((await site.signedIn(token, '/api/crossword/nothing')).status).toBe(404);
    expect((await site.request('/api/crossword/check', write('POST', { lines: SEEDED, player: '' }))).status).toBe(401);
  });

  it('lists open games before closed ones', async () => {
    const make = async (title: string): Promise<number> => ((await (await send('POST', '/api/crossword/games', { title, theme: '', rules: OPEN_RULES })).json()) as CrosswordGameDetail).game.id;
    const shut = await make('Shut');
    await send('PATCH', `/api/crossword/games/${shut}`, { title: 'Shut', theme: '', rules: OPEN_RULES, closed: true });
    site.now += 10;
    await make('Newest');
    const games = ((await (await site.signedIn(token, '/api/crossword')).json()) as CrosswordGames).games.map((game) => game.title);
    expect(games.at(-1)).toBe('Shut');
    expect(games.indexOf('Newest')).toBeLessThan(games.indexOf('The Hi-Pointe crossword'));
  });
});
