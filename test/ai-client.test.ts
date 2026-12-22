import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/tools';
import { aiNeeds, aiOn, answerBlocks, chatOfHash, problemText, providerLabel, sectionHeading, tagPieces, unknownTags } from '../web/app/ai-store';
import { noteSave, saveState, type SaveState } from '../web/app/api';
import { saveText } from '../web/app/save-text';
import { sheetIds, type Sheet } from '../web/app/regulations/scenario';

const ready = { serverReady: true, provider: 'openai' as const, keyEnd: 'WXYZ', model: 'm', webSearch: true, enabled: true };

function files(directory: string): string[] {
  return readdirSync(join(ROOT, directory), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]));
}

describe('AI chat in the browser', () => {
  it('shows only when the server is ready, a model is chosen and AI mode is on', () => {
    expect(aiOn(ready)).toBe(true);
    expect(aiOn(null)).toBe(false);
    expect(aiOn({ ...ready, enabled: false })).toBe(false);
    expect(aiOn({ ...ready, serverReady: false })).toBe(false);
    expect(aiOn({ ...ready, model: '' })).toBe(false);
  });

  it('turns an answer into paragraphs and lists', () => {
    expect(answerBlocks('First line\nsame paragraph\n\n- one\n* two\n1. three\n\nLast')).toEqual([
      { kind: 'paragraph', lines: ['First line', 'same paragraph'] },
      { kind: 'list', lines: ['one', 'two', 'three'] },
      { kind: 'paragraph', lines: ['Last'] },
    ]);
    expect(answerBlocks('\n\n')).toEqual([]);
    expect(answerBlocks('Text\n- item\nMore text')).toEqual([
      { kind: 'paragraph', lines: ['Text'] },
      { kind: 'list', lines: ['item'] },
      { kind: 'paragraph', lines: ['More text'] },
    ]);
  });

  it('turns the six section names into headings, however the model marks them', () => {
    expect(['Hard rules', '## Gray areas', '**Hi-Pointe best practice**', 'ESCALATION TRIGGERS:', 'Documentation checklist', 'Questions to answer first:'].map(sectionHeading)).toEqual([
      'Hard rules',
      'Gray areas',
      'Hi-Pointe best practice',
      'Escalation triggers',
      'Documentation checklist',
      'Questions to answer first',
    ]);
    expect(sectionHeading('Hard rules apply here')).toBeNull();
    expect(answerBlocks('Hard rules\n- A [R1]\nGray areas\nNothing clear.')).toEqual([
      { kind: 'heading', lines: ['Hard rules'] },
      { kind: 'list', lines: ['A [R1]'] },
      { kind: 'heading', lines: ['Gray areas'] },
      { kind: 'paragraph', lines: ['Nothing clear.'] },
    ]);
  });

  it('finds each citation tag, and the ones that were not sent', () => {
    expect(tagPieces('Orders online [R1] and [T2], not [X3] or [R0].')).toEqual([
      { text: 'Orders online ', tag: null },
      { text: '[R1]', tag: 'R1' },
      { text: ' and ', tag: null },
      { text: '[T2]', tag: 'T2' },
      { text: ', not [X3] or [R0].', tag: null },
    ]);
    expect(unknownTags('[R1] [R9] [R9] [T2]', new Set(['R1', 'T2']))).toEqual(['R9']);
    expect(chatOfHash('#chat-12')).toBe(12);
    expect(chatOfHash('#chat-0')).toBeNull();
    expect(chatOfHash('#market-sales')).toBeNull();
  });

  it('sends exactly the rows and paragraphs on the sheet', () => {
    const entry = (id: number) => ({ row: { id } }) as never;
    const sheet = { rules: [{ rows: [entry(4), entry(5)] }], deadlines: [entry(9)], questions: [entry(11)], words: [], text: [{ block: { id: 70 } }], textMore: 3 } as unknown as Sheet;
    expect(sheetIds(sheet)).toEqual({ rowIds: [4, 5, 9, 11], blockIds: [70] });
  });

  it('says what went wrong in plain words, naming the provider', () => {
    expect(providerLabel('xai')).toBe('xAI (Grok)');
    expect(providerLabel('nobody')).toBe('The provider');
    expect(problemText({ error: 'key_refused', detail: 'Invalid key' }, 'google')).toBe('Google (Gemini) refused this key. Google (Gemini) said: Invalid key');
    expect(problemText({ error: 'provider_busy', detail: '' }, 'meta')).toBe('Meta is busy, or this key has reached its limit. Try again in a minute.');
    expect(problemText({ error: 'key_unreadable', detail: '' }, 'openai')).toBe('The saved key can no longer be read. Paste the key again and save it.');
    expect(problemText({ error: 'provider_failed', detail: '' }, 'anthropic')).toBe('Anthropic (Claude) returned an error.');
  });

  it('never calls a provider from the browser', () => {
    for (const file of files('web')) {
      if (!/\.(tsx?|js|html)$/.test(file)) continue;
      expect([file, /api\.openai\.com|api\.x\.ai|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.meta\.ai/.test(readFileSync(join(ROOT, file), 'utf8'))]).toEqual([file, false]);
    }
  });

  it('keeps the key field out of the browser autofill and never shows a saved key', () => {
    const settings = readFileSync(join(ROOT, 'web/app/parts/AiSettings.tsx'), 'utf8');
    expect(settings).toMatch(/id="ai-key"\s+type="password"\s+autocomplete="off"/);
    expect(settings).toContain("setKey('');");
  });
});

describe('the AI switch', () => {
  const off = { serverReady: true, provider: null, keyEnd: '', model: '', webSearch: true, enabled: false } as const;

  it('always shows, and says what is still needed before it can be on', () => {
    expect(aiNeeds({ ...off, serverReady: false })).toContain('not set up on the server');
    expect(aiNeeds(off)).toBe('To turn it on, choose a provider below and save a key from it. Then choose a model.');
    expect(aiNeeds({ ...off, provider: 'openai', keyEnd: 'WXYZ' })).toBe('The key is saved. Choose a model below, then press On.');
    expect(aiNeeds({ ...off, provider: 'openai', keyEnd: 'WXYZ', model: 'model-1' })).toBe('');
    const part = readFileSync(join(ROOT, 'web/app/parts/AiSettings.tsx'), 'utf8');
    expect(part.indexOf('aria-label="AI mode"')).toBeLessThan(part.indexOf('{saved && ('));
  });

  it('is in Settings, on the AI chat page while it is off, and in the AI tool on the desk', () => {
    for (const path of ['parts/SidePanel.tsx', 'pages/AiChatPage.tsx', 'parts/DeskAi.tsx']) expect(readFileSync(join(ROOT, 'web/app', path), 'utf8'), path).toContain('<AiSettings />');
  });
});

describe('the saved mark on the desk', () => {
  const now = (): SaveState['state'] | undefined => saveState()?.state;

  it('says saving, then saved with the time, and keeps saying a change was missed until the next one', () => {
    expect(saveText(saveState())).toBe('Saves by itself');
    noteSave('start');
    noteSave('start');
    noteSave('done');
    expect(now()).toBe('saving');
    noteSave('done');
    expect(now()).toBe('saved');
    noteSave('start');
    noteSave('start');
    noteSave('failed');
    noteSave('done');
    expect(now()).toBe('failed');
    noteSave('start');
    noteSave('done');
    expect(now()).toBe('saved');
    expect(saveText({ state: 'saved', at: 1_800_000_000 })).toBe('Saved 2:00 AM');
    expect(saveText({ state: 'failed', at: 1 })).toBe('The last change was not saved');
  });
});
