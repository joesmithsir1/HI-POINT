import { useEffect, useRef, useState } from 'preact/hooks';
import type { AiChat, AiChatSummary } from '../../../src/shared/api';
import { centralDate, centralDateTime } from '../../shared/central-time';
import { aiOn, askAi, chatHash, chatOfHash, deleteAiChat, endAiScenario, loadAiChat, loadAiChats, problemText, providerLabel, useAiSettings } from '../ai-store';
import { useBarTitle } from '../bar-store';
import { openScreen } from '../parts/Screens';
import { usePhone } from '../phone';
import { goBack, Link, useTrail } from '../router';
import { SCENARIO_PATH } from '../regulations/scenario';
import { AiSettings } from '../parts/AiSettings';
import { Compose, Message, Waiting } from '../parts/AiMessages';
import { ConfirmButton } from '../parts/ConfirmButton';
import { openWorkspaceWindow } from '../workspace-window';

const CHATS = 'chats';

export function AiChatPage() {
  const settings = useAiSettings();
  const [chats, setChats] = useState<AiChatSummary[] | null>(null);
  const [chat, setChat] = useState<AiChat | null>(null);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const phone = usePhone();
  const trail = useTrail();
  const listing = phone && trail[0] === CHATS;
  useBarTitle(listing ? 'Your chats' : null, 0);
  const list = useRef<HTMLOListElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  async function open(id: number): Promise<void> {
    setStatus('');
    const result = await loadAiChat(id);
    if (!result.ok) return setStatus(problemText(result.problem, settings?.provider ?? ''));
    setChat(result.value);
    history.replaceState(history.state, '', `${location.pathname}${location.search}${chatHash(id)}`);
  }

  async function endSession(id: number): Promise<void> {
    const result = await endAiScenario(id);
    if (!result.ok) return setStatus(problemText(result.problem, settings?.provider ?? ''));
    setChat(result.value);
    void refreshChats();
  }

  async function refreshChats(): Promise<void> {
    const result = await loadAiChats();
    if (result.ok) setChats(result.value.chats);
  }

  useEffect(() => {
    void refreshChats();
    const wanted = chatOfHash(location.hash);
    if (wanted !== null) void open(wanted);
  }, []);

  useEffect(() => {
    if ((chat?.messages.length ?? 0) === 0 && asking === null) return;
    list.current?.lastElementChild?.scrollIntoView({ block: 'start' });
  }, [chat?.messages.length, asking]);

  if (settings === null) return null;
  if (!aiOn(settings)) {
    return (
      <section class="plate ai-off">
        <h2>AI mode is off</h2>
        <p class="basis">It reads everything in this site and everything you can see in the workspace, and it can search the web. The key comes from the provider you choose, and each question is billed to it. A ChatGPT or Claude subscription does not include one.</p>
        <AiSettings />
      </section>
    );
  }

  function startNew(): void {
    if (listing) goBack();
    history.replaceState(history.state, '', location.pathname);
    setChat(null);
    setStatus('');
    box.current?.focus();
  }

  async function sendDraft(): Promise<void> {
    const text = draft.trim();
    if (text === '' || asking !== null) return;
    setAsking(text);
    setStatus('');
    const result = await askAi(chat?.id ?? null, text);
    setAsking(null);
    if (!result.ok) {
      setStatus(problemText(result.problem, settings?.provider ?? ''));
      return;
    }
    setDraft('');
    setChat(result.value);
    history.replaceState(history.state, '', `${location.pathname}${chatHash(result.value.id)}`);
    void refreshChats();
  }

  async function remove(id: number): Promise<void> {
    const result = await deleteAiChat(id);
    if (!result.ok) return setStatus(problemText(result.problem, settings?.provider ?? ''));
    if (chat?.id === id) setChat(null);
    void refreshChats();
  }

  const messages = chat?.messages ?? [];
  const scenario = chat?.scenario ?? null;
  const sources = scenario === null ? null : new Map(scenario.sources.map((source) => [source.tag, source]));
  const ended = scenario !== null && scenario.endedAt !== null;

  return (
    <div class="ai-chat-frame">
      <div class="ai-chat">
        {(!phone || listing) && (
          <aside class="plate ai-chat-list" aria-labelledby="ai-chat-list-title">
            <div class="ai-chat-list-head">
              <h2 id="ai-chat-list-title">Your chats</h2>
              <button data-hint="Starts an empty chat" class="button button-small" type="button" onClick={startNew}>
                New chat
              </button>
            </div>
            <p class="ai-chat-private">Only you can see your chats.</p>
            {chats !== null && chats.length === 0 && <p class="empty">No chats yet.</p>}
            <ul class="ai-chat-links">
              {(chats ?? []).map((entry) => (
                <li key={entry.id} class={entry.id === chat?.id ? 'is-current' : undefined}>
                  <button data-hint="Opens this chat" class="ai-chat-link" type="button" aria-current={entry.id === chat?.id ? 'true' : undefined} onClick={() => void open(entry.id).then(() => listing && goBack())}>
                    <span class="ai-chat-link-title">{entry.title}</span>
                    {entry.kind === 'scenario' && <span class="ai-chat-link-kind">Scenario session</span>}
                    {entry.desk !== '' && <span class="ai-chat-link-kind">{entry.desk === 'mine' ? 'Your desk' : 'Project desk'}</span>}
                    <span class="ai-chat-link-date">{centralDate(entry.updatedAt)}</span>
                  </button>
                  <ConfirmButton label="Delete" confirmLabel="Delete it" describes={`the chat ${entry.title}`} onConfirm={() => void remove(entry.id)} />
                </li>
              ))}
            </ul>
          </aside>
        )}
        {!listing && (
          <section class="plate ai-conversation" aria-labelledby="ai-conversation-title">
            <div class="ai-conversation-head">
              {phone && (
                <div class="phone-chat-tools">
                  <button data-hint="Lists your chats" class="button button-small" type="button" onClick={() => openScreen(trail, 0, CHATS)}>
                    Your chats
                  </button>
                  <button data-hint="Starts an empty chat" class="button button-small" type="button" onClick={startNew}>
                    New chat
                  </button>
                </div>
              )}
              <h2 id="ai-conversation-title">{chat?.title ?? 'New chat'}</h2>
              <p class="ai-conversation-basis">
                {scenario === null
                  ? `${providerLabel(settings.provider)}, ${settings.model}. Web search ${settings.webSearch ? 'on' : 'off'}.`
                  : `${providerLabel(settings.provider)}, ${settings.model}. Answers come only from the ${scenario.sources.length} sources sent from the scenario sheet. No web search.`}
              </p>
            </div>
            {scenario !== null && (
              <div class={`ai-scenario-strip${ended ? ' is-ended' : ''}`}>
                <span class="ai-scenario-mark" aria-hidden="true" />
                <p>
                  <span class="ai-scenario-word">{ended ? 'Scenario session ended' : 'Scenario session'}</span> {scenario.label}
                  {ended && scenario.endedAt !== null && <span class="ai-scenario-when">, ended {centralDateTime(scenario.endedAt)}</span>}
                </p>
                {ended ? (
                  <Link class="button button-small" href={SCENARIO_PATH} hint="Opens Scenario mode on the regulations page">
                    New scenario
                  </Link>
                ) : (
                  <button data-hint="Ends this scenario session. No more questions can be sent to it." class="button button-small" type="button" onClick={() => void endSession(chat!.id)}>
                    End session
                  </button>
                )}
              </div>
            )}
            {messages.length === 0 && asking === null && <p class="empty ai-conversation-empty">Ask about anything in the site or your workspace, including what is inside your projects. Answers say which site data they used. Ask for help with a project and the answer comes with suggestions you can add.</p>}
            <ol class="ai-messages" ref={list}>
              {messages.map((message) => (
                <Message key={message.id} message={message} sources={sources} provider={settings.provider ?? ''} onChat={setChat} onOpen={openWorkspaceWindow} />
              ))}
              {asking !== null && <Waiting question={asking} />}
            </ol>
            <p class="form-status" role="status">
              {status}
            </p>
            {ended ? (
              <p class="empty ai-ended-note">This session has ended, so no more questions can be sent to it. The answers stay here.</p>
            ) : (
              <Compose
                id="ai-draft"
                box={box}
                draft={draft}
                busy={asking !== null}
                placeholder="Ask a question. Enter sends. Shift and Enter starts a new line."
                onDraft={setDraft}
                onSend={() => void sendDraft()}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
