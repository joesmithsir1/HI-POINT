import { useEffect, useRef } from 'preact/hooks';
import type { Project } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { aiOn, problemText, providerLabel, useAiSettings, type AiPlace } from '../ai-store';
import { askOnDesk, changeTalk, openEarlier, talkKey, useDeskTalk } from '../desk-ai-store';
import { navigate } from '../router';
import { AiSettings } from './AiSettings';
import { Compose, Message, Waiting } from './AiMessages';

export const PROJECT_STARTERS = [
  'Suggest the tasks needed to finish this project, in order, with due dates.',
  'What is missing from this project?',
  'Find what the site knows that helps this project, and suggest notes from it.',
  'Check this project against the Missouri cannabis regulations.',
  'Suggest a budget: what this needs that costs money.',
];

export const DESK_STARTERS = [
  'What needs my attention this week?',
  'Turn what is on my desk into a project.',
  'Give me ideas that fit what is on my desk.',
  'What on my desk is out of date or finished?',
];

export function DeskAi({ project }: { project: Project | null }) {
  const place: AiPlace = project === null ? { desk: 'mine' } : { desk: 'project', projectId: project.id };
  const key = talkKey(place);
  const settings = useAiSettings();
  const talk = useDeskTalk(place);
  const list = useRef<HTMLOListElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const messages = talk.chat?.messages ?? [];

  useEffect(() => {
    if (talk.problem !== null) status.current?.scrollIntoView({ block: 'center' });
    else list.current?.lastElementChild?.scrollIntoView({ block: 'start' });
  }, [messages.length, talk.asking, talk.problem]);

  if (settings === null) return null;
  if (!aiOn(settings)) {
    return (
      <div class="desk-ai-off">
        <p class="basis">AI mode is off. Turn it on here or in Settings on the main site. It is the same switch. The key comes from the provider you choose, and each question is billed to it. A ChatGPT or Claude subscription does not include one.</p>
        <AiSettings />
      </div>
    );
  }

  const earlier = (talk.earlier ?? []).filter((chat) => chat.id !== talk.chat?.id);
  const starters = project === null ? DESK_STARTERS : PROJECT_STARTERS;

  return (
    <div class="desk-ai">
      <div class="desk-ai-head">
        <p class="desk-ai-about">
          {project === null ? 'Working on your desk.' : `Working on ${project.title}.`} It can read everything in the site and everything you can see in the workspace. Nothing goes in until you press Add.
        </p>
        {talk.chat !== null && (
          <button data-hint="Starts an empty chat about what is on the desk" class="button button-small" type="button" disabled={talk.asking !== null} onClick={() => changeTalk(key, { chat: null, problem: null })}>
            New chat
          </button>
        )}
      </div>
      {messages.length === 0 && talk.asking === null && (
        <ul class="desk-ai-starters">
          {starters.map((starter) => (
            <li key={starter}>
              <button data-hint="Asks this now" class="desk-ai-starter" type="button" onClick={() => void askOnDesk(place, starter)}>
                {starter}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ol class="ai-messages" ref={list}>
        {messages.map((message) => (
          <Message key={message.id} message={message} sources={null} provider={settings.provider ?? ''} onChat={(chat) => changeTalk(key, { chat })} onOpen={navigate} />
        ))}
        {talk.asking !== null && <Waiting question={talk.asking} />}
      </ol>
      <p class="form-status" role="status" ref={status}>
        {talk.problem === null ? '' : problemText(talk.problem, settings.provider ?? '')}
      </p>
      <Compose
        id="desk-ai-draft"
        draft={talk.draft}
        busy={talk.asking !== null}
        placeholder={project === null ? 'Ask about your desk or anything in the site.' : 'Ask for help with this project.'}
        onDraft={(draft) => changeTalk(key, { draft })}
        onSend={() => void askOnDesk(place, talk.draft)}
      />
      <p class="desk-ai-model">
        {providerLabel(settings.provider)}, {settings.model}. Web search {settings.webSearch ? 'on' : 'off'}.
      </p>
      {earlier.length > 0 && (
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Earlier chats on this desk
          </summary>
          <ul class="desk-ai-earlier">
            {earlier.map((chat) => (
              <li key={chat.id}>
                <button data-hint="Opens this chat" class="desk-ai-starter" type="button" onClick={() => void openEarlier(place, chat.id)}>
                  {chat.title}
                  <span>{centralDate(chat.updatedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
