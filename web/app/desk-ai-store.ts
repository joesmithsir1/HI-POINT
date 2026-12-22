import { useEffect, useState } from 'preact/hooks';
import type { AiChat, AiChatSummary } from '../../src/shared/api';
import { askAi, loadAiChat, loadAiChats, type AiPlace, type AiProblem } from './ai-store';

export interface DeskTalk {
  chat: AiChat | null;
  earlier: AiChatSummary[] | null;
  asking: string | null;
  draft: string;
  problem: AiProblem | null;
}

const EMPTY: DeskTalk = { chat: null, earlier: null, asking: null, draft: '', problem: null };
const talks = new Map<string, DeskTalk>();
const listeners = new Set<() => void>();

export const talkKey = (place: AiPlace): string => (place.desk === 'mine' ? 'mine' : `project-${place.projectId}`);
export const talkOf = (key: string): DeskTalk => talks.get(key) ?? EMPTY;

export function changeTalk(key: string, change: Partial<DeskTalk>): void {
  talks.set(key, { ...talkOf(key), ...change });
  for (const listener of listeners) listener();
}

export function onThisDesk(chats: AiChatSummary[], place: AiPlace): AiChatSummary[] {
  return chats.filter((chat) => chat.desk === place.desk && (place.desk === 'mine' || chat.projectId === place.projectId));
}

async function loadEarlier(place: AiPlace): Promise<void> {
  const result = await loadAiChats();
  if (result.ok) changeTalk(talkKey(place), { earlier: onThisDesk(result.value.chats, place) });
}

export function useDeskTalk(place: AiPlace): DeskTalk {
  const key = talkKey(place);
  const [talk, setTalk] = useState(() => talkOf(key));
  useEffect(() => {
    const update = (): void => setTalk(talkOf(key));
    listeners.add(update);
    update();
    void loadEarlier(place);
    return () => {
      listeners.delete(update);
    };
  }, [key]);
  return talk;
}

export async function askOnDesk(place: AiPlace, text: string): Promise<void> {
  const key = talkKey(place);
  const question = text.trim();
  if (question === '' || talkOf(key).asking !== null) return;
  changeTalk(key, { asking: question, problem: null });
  const result = await askAi(talkOf(key).chat?.id ?? null, question, place);
  if (!result.ok) return changeTalk(key, { asking: null, draft: question, problem: result.problem });
  changeTalk(key, { asking: null, draft: '', chat: result.value });
  void loadEarlier(place);
}

export async function openEarlier(place: AiPlace, id: number): Promise<void> {
  const key = talkKey(place);
  const result = await loadAiChat(id);
  changeTalk(key, result.ok ? { chat: result.value, problem: null } : { problem: result.problem });
}
