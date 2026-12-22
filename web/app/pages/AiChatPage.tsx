import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type AiChat, type AiChatSummary, type AiMessage, type AiScenarioSource } from '../../../src/shared/api';
import { centralDate, centralDateTime } from '../../shared/central-time';
import { aiOn, answerBlocks, askAi, chatHash, chatOfHash, deleteAiChat, endAiScenario, loadAiChat, loadAiChats, problemText, providerLabel, tagPieces, unknownTags, useAiSettings } from '../ai-store';
import { focusRuleBlock } from '../regulations-store';
import { Link } from '../router';
import { SCENARIO_PATH } from '../regulations/scenario';
import { ConfirmButton } from '../parts/ConfirmButton';

function Line({ text, sources }: { text: string; sources: Map<string, AiScenarioSource> | null }) {
  if (sources === null) return <>{text}</>;
  return (
    <>
      {tagPieces(text).map((piece, index) => {
        if (piece.tag === null) return piece.text;
        const source = sources.get(piece.tag);
        if (source === undefined)
          return (
            <span key={index} class="ai-tag is-unknown" title="Not one of the sources sent">
              {piece.text}
            </span>
          );
        return (
          <Link key={index} class="ai-tag" href={source.path} hint={`Opens ${source.label} in the regulations`} onNavigate={() => focusRuleBlock(source.blockId)}>
            {source.label}
          </Link>
        );
      })}
    </>
  );
}

function Answer({ message, sources }: { message: AiMessage; sources: Map<string, AiScenarioSource> | null }) {
  const unknown = sources === null ? [] : unknownTags(message.text, sources);
  return (
    <div class="ai-answer">
      {answerBlocks(message.text).map((block, index) =>
        block.kind === 'heading' ? (
          <h4 key={index} class="ai-section">
            {block.lines[0]}
          </h4>
        ) : block.kind === 'list' ? (
          <ul key={index}>
            {block.lines.map((line, item) => (
              <li key={item}>
                <Line text={line} sources={sources} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={index}>
            <Line text={block.lines.join(' ')} sources={sources} />
          </p>
        ),
      )}
      {(message.dataUsed.length > 0 || message.sources.length > 0 || unknown.length > 0) && (
        <dl class="ai-basis">
          {message.dataUsed.length > 0 && (
            <>
              <dt>Site data used</dt>
              <dd>{message.dataUsed.join(', ')}</dd>
            </>
          )}
          {unknown.length > 0 && (
            <>
              <dt>Citations not in the sources sent</dt>
              <dd class="ai-basis-warning">{unknown.join(', ')}</dd>
            </>
          )}
          {message.sources.length > 0 && (
            <>
              <dt>Web sources</dt>
              <dd>
                <ol class="ai-sources">
                  {message.sources.map((source) => (
                    <li key={source.url}>
                      <a href={source.url} target="_blank" rel="noopener noreferrer">
                        {source.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}

function Message({ message, sources }: { message: AiMessage; sources: Map<string, AiScenarioSource> | null }) {
  const person = message.role === 'person';
  return (
    <li class={`ai-message ${person ? 'is-person' : 'is-assistant'}`}>
      <p class="ai-message-head">
        <span class="ai-message-who">{person ? 'You' : `${providerLabel(message.provider)}, ${message.model}`}</span>
        <span class="ai-message-when">{centralDateTime(message.createdAt)}</span>
      </p>
      {person ? <p class="ai-question">{message.text}</p> : <Answer message={message} sources={sources} />}
    </li>
  );
}

function useSeconds(running: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (!running) return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return seconds;
}

export function AiChatPage() {
  const settings = useAiSettings();
  const [chats, setChats] = useState<AiChatSummary[] | null>(null);
  const [chat, setChat] = useState<AiChat | null>(null);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const seconds = useSeconds(asking !== null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  async function open(id: number): Promise<void> {
    setStatus('');
    const result = await loadAiChat(id);
    if (!result.ok) return setStatus(problemText(result.problem, settings?.provider ?? ''));
    setChat(result.value);
    history.replaceState(null, '', `${location.pathname}${chatHash(id)}`);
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
    end.current?.scrollIntoView({ block: 'end' });
  }, [chat?.messages.length, asking]);

  if (settings === null) return null;
  if (!aiOn(settings)) {
    return (
      <section class="plate ai-off">
        <h2>AI mode is off</h2>
        <p class="empty">To use AI chat, open Settings, save a key from a provider, choose a model and turn AI mode on.</p>
      </section>
    );
  }

  function startNew(): void {
    history.replaceState(null, '', location.pathname);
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
    history.replaceState(null, '', `${location.pathname}${chatHash(result.value.id)}`);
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
                <button data-hint="Opens this chat" class="ai-chat-link" type="button" aria-current={entry.id === chat?.id ? 'true' : undefined} onClick={() => void open(entry.id)}>
                  <span class="ai-chat-link-title">{entry.title}</span>
                {entry.kind === 'scenario' && <span class="ai-chat-link-kind">Scenario session</span>}
                  <span class="ai-chat-link-date">{centralDate(entry.updatedAt)}</span>
                </button>
                <ConfirmButton label="Delete" confirmLabel="Delete it" describes={`the chat ${entry.title}`} onConfirm={() => void remove(entry.id)} />
              </li>
            ))}
          </ul>
        </aside>
        <section class="plate ai-conversation" aria-labelledby="ai-conversation-title">
          <div class="ai-conversation-head">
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
          {messages.length === 0 && asking === null && <p class="empty ai-conversation-empty">Ask about Hi-Pointe, its competitors, the market, the regulations, the area or your workspace. Answers say which site data they used.</p>}
          <ol class="ai-messages">
            {messages.map((message) => (
              <Message key={message.id} message={message} sources={sources} />
            ))}
            {asking !== null && (
              <>
                <li class="ai-message is-person is-waiting">
                  <p class="ai-message-head">
                    <span class="ai-message-who">You</span>
                  </p>
                  <p class="ai-question">{asking}</p>
                </li>
                <li class="ai-message is-assistant is-waiting" aria-live="polite">
                  <p class="ai-working">
                    <span class="ai-working-mark" aria-hidden="true" />
                    Working on the answer, {seconds} {seconds === 1 ? 'second' : 'seconds'}
                  </p>
                </li>
              </>
            )}
          </ol>
          <div ref={end} />
          <p class="form-status" role="status">
            {status}
          </p>
          {ended ? (
            <p class="empty ai-ended-note">This session has ended, so no more questions can be sent to it. The answers stay here.</p>
          ) : (
            <form
              class="ai-compose"
              onSubmit={(event) => {
                event.preventDefault();
                void sendDraft();
              }}
            >
              <label class="visually-hidden" for="ai-draft">
                Your question
              </label>
              <textarea
                id="ai-draft"
                ref={box}
                rows={3}
                maxLength={LIMITS.aiMessage}
                placeholder="Ask a question. Enter sends. Shift and Enter starts a new line."
                value={draft}
                disabled={asking !== null}
                onInput={(event) => setDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                    event.preventDefault();
                    void sendDraft();
                  }
                }}
              />
              <button data-hint="Sends your question" class="button button-solid" type="submit" disabled={asking !== null || draft.trim() === ''}>
                Send
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
