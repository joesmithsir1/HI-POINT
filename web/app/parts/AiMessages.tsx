import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type AiChat, type AiMessage, type AiScenarioSource, type AiSuggestion } from '../../../src/shared/api';
import { centralDateTime } from '../../shared/central-time';
import { answerBlocks, decideSuggestion, problemText, providerLabel, tagPieces, unknownTags } from '../ai-store';
import { focusRuleBlock } from '../regulations-store';
import { Link } from '../router';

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

function Suggestion({ suggestion, busy, onDecide, onOpen }: { suggestion: AiSuggestion; busy: boolean; onDecide: (add: boolean) => void; onOpen: (path: string) => void }) {
  const added = suggestion.state === 'added';
  return (
    <li class={`ai-suggestion is-${suggestion.state}`}>
      <p class="ai-suggestion-kind">
        {suggestion.label}. {suggestion.where}
      </p>
      <p class="ai-suggestion-title">{suggestion.title}</p>
      {suggestion.details.length > 0 && (
        <ul class="ai-suggestion-details">
          {suggestion.details.map((detail, index) => (
            <li key={index}>{detail}</li>
          ))}
        </ul>
      )}
      <div class="ai-suggestion-actions">
        {added ? (
          <span class="ai-suggestion-state">Added</span>
        ) : (
          <button data-hint={`Adds this. ${suggestion.where}`} class="button button-small button-solid" type="button" disabled={busy} aria-label={`Add: ${suggestion.title}`} onClick={() => onDecide(true)}>
            Add
          </button>
        )}
        {suggestion.state === 'open' && (
          <button data-hint="Leaves this out. It can still be added later" class="button button-small" type="button" disabled={busy} aria-label={`Leave out: ${suggestion.title}`} onClick={() => onDecide(false)}>
            Leave out
          </button>
        )}
        {suggestion.state === 'declined' && <span class="ai-suggestion-state">Left out</span>}
        {added && suggestion.path !== '' && (
          <button data-hint="Lays the new project out on the desk" class="button button-small" type="button" onClick={() => onOpen(suggestion.path)}>
            Open it
          </button>
        )}
      </div>
    </li>
  );
}

function Suggestions({ message, onOpen, onChat, provider }: { message: AiMessage; onOpen: (path: string) => void; onChat: (chat: AiChat) => void; provider: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const open = message.suggestions.flatMap((suggestion, index) => (suggestion.state === 'open' ? [index] : []));
  const added = message.suggestions.filter((suggestion) => suggestion.state === 'added').length;

  async function decide(indexes: number[], add: boolean): Promise<void> {
    setBusy(true);
    setStatus('');
    for (const index of indexes) {
      const result = await decideSuggestion(message.id, index, add, message.suggestions[index]!.kind);
      if (!result.ok) {
        setStatus(`${message.suggestions[index]!.title}: ${problemText(result.problem, provider)}`);
        break;
      }
      onChat(result.value);
    }
    setBusy(false);
  }

  return (
    <section class="ai-suggestions" aria-label="Suggestions">
      {message.suggestions.length > 0 && (
        <header class="ai-suggestions-head">
          <h4>Suggestions</h4>
          <span class="ai-suggestions-count">
            {added} of {message.suggestions.length} added
          </span>
          {open.length > 1 && (
            <button data-hint="Adds every suggestion not yet added or left out" class="button button-small" type="button" disabled={busy} onClick={() => void decide(open, true)}>
              Add all {open.length}
            </button>
          )}
        </header>
      )}
      <ul class="ai-suggestion-list">
        {message.suggestions.map((suggestion, index) => (
          <Suggestion key={index} suggestion={suggestion} busy={busy} onDecide={(add) => void decide([index], add)} onOpen={onOpen} />
        ))}
      </ul>
      {message.suggestionsUnread > 0 && (
        <p class="ai-suggestions-unread">
          {message.suggestionsUnread === 1 ? 'One suggestion came back incomplete and is not shown.' : `${message.suggestionsUnread} suggestions came back incomplete and are not shown.`} Ask again to get {message.suggestionsUnread === 1 ? 'it' : 'them'}.
        </p>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </section>
  );
}

export function Message({ message, sources, onOpen, onChat, provider }: { message: AiMessage; sources: Map<string, AiScenarioSource> | null; onOpen: (path: string) => void; onChat: (chat: AiChat) => void; provider: string }) {
  const person = message.role === 'person';
  return (
    <li class={`ai-message ${person ? 'is-person' : 'is-assistant'}`}>
      <p class="ai-message-head">
        <span class="ai-message-who">{person ? 'You' : `${providerLabel(message.provider)}, ${message.model}`}</span>
        <span class="ai-message-when">{centralDateTime(message.createdAt)}</span>
      </p>
      {person ? <p class="ai-question">{message.text}</p> : <Answer message={message} sources={sources} />}
      {(message.suggestions.length > 0 || message.suggestionsUnread > 0) && <Suggestions message={message} onOpen={onOpen} onChat={onChat} provider={provider} />}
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

export function Waiting({ question }: { question: string }) {
  const seconds = useSeconds(true);
  return (
    <>
      <li class="ai-message is-person is-waiting">
        <p class="ai-message-head">
          <span class="ai-message-who">You</span>
        </p>
        <p class="ai-question">{question}</p>
      </li>
      <li class="ai-message is-assistant is-waiting" aria-live="polite">
        <p class="ai-working">
          <span class="ai-working-mark" aria-hidden="true" />
          Working on the answer, {seconds} {seconds === 1 ? 'second' : 'seconds'}
        </p>
      </li>
    </>
  );
}

export function Compose({ id, draft, busy, placeholder, box, onDraft, onSend }: { id: string; draft: string; busy: boolean; placeholder: string; box?: RefObject<HTMLTextAreaElement | null>; onDraft: (text: string) => void; onSend: () => void }) {
  return (
    <form
      class="ai-compose"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <label class="visually-hidden" for={id}>
        Your question
      </label>
      <textarea
        id={id}
        ref={box}
        rows={3}
        maxLength={LIMITS.aiMessage}
        placeholder={placeholder}
        value={draft}
        disabled={busy}
        onInput={(event) => onDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            onSend();
          }
        }}
      />
      <button data-hint="Sends your question" class="button button-solid" type="submit" disabled={busy || draft.trim() === ''}>
        Send
      </button>
    </form>
  );
}
