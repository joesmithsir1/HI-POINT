import { useEffect, useState } from 'preact/hooks';
import { PutOnDesk } from './PutOnDesk';
import { LIMITS, OWN_IDEAS_THEME, PICTURE_PATH, type Contact, type IdeaCard, type IdeaDeck, type PinInput } from '../../../src/shared/api';
import { contactsOfIdea, partnerInput } from '../contacts';
import { useContacts } from '../contacts-store';
import { addIdeaCard, removeIdeaCard, setIdeaCardAside, setIdeaCardPicture, useIdeaDeck } from '../idea-cards-store';
import { usePictures } from '../pictures-store';
import { addMaterial, changeProject, createProject, useProjects } from '../projects-store';
import { navigate } from '../router';
import { anotherCard, cardsBehind, ideasOnHand, placeOf, searchCards, SET_ASIDE_TAB, tabsOf, turn } from '../rolodex';
import { findPin, savePin, useWorkspace } from '../workspace-store';
import { MAIN_WINDOW } from '../workspace-window';
import { ConfirmButton } from './ConfirmButton';

type Turn = 'forward' | 'back' | 'still';

function pinOf(card: IdeaCard): PinInput {
  return { itemKey: `idea-card:${card.id}`, title: card.title, detail: card.idea, path: '/workspace' };
}

function CardActions({ card, linked, onStatus }: { card: IdeaCard; linked: Contact[]; onStatus: (status: string) => void }) {
  const { pins } = useWorkspace();
  const projects = (useProjects() ?? []).filter((project) => !project.archived);
  const [projectId, setProjectId] = useState(0);
  const chosen = projects.find((project) => project.id === projectId) ?? projects[0];
  const pinned = findPin(pins, pinOf(card).itemKey) !== undefined;
  const own = usePictures().pictures ?? [];

  async function pin(): Promise<void> {
    onStatus((await savePin(pinOf(card))) === null ? 'This was not pinned. Try again.' : 'Pinned. It is in Pinned items below.');
  }

  async function addToProject(): Promise<void> {
    if (chosen === undefined) return;
    onStatus((await addMaterial(chosen.id, pinOf(card))) ? `Added to ${chosen.title}, under Material.` : 'This was not added. Try again.');
  }

  async function startProject(): Promise<void> {
    const created = await createProject({ kind: 'project', title: card.title.slice(0, LIMITS.projectTitle), goal: card.idea.slice(0, LIMITS.projectGoal), eventDate: '' });
    if (created === null) return onStatus('The project was not started. Try again.');
    await addMaterial(created.id, pinOf(card));
    for (const contact of linked) await changeProject(created.id, 'POST', '/partners', partnerInput(contact));
    navigate(`/workspace/projects/${created.id}`);
  }

  async function aside(setAside: boolean): Promise<void> {
    if (!(await setIdeaCardAside(card.id, setAside))) onStatus('This was not saved. Try again.');
  }

  async function picture(pictureId: number | null): Promise<void> {
    onStatus((await setIdeaCardPicture(card.id, pictureId)) ? (pictureId === null ? 'The picture is off this card.' : 'The picture is on this card. Everyone who signs in can see it here.') : 'This was not saved. Try again.');
  }

  return (
    <div class="idea-card-actions">
      <PutOnDesk offer={{ kind: 'idea', refKey: String(card.id), title: card.title, pin: pinOf(card) }} />
      <button data-hint={pinned ? 'This idea is in your workspace' : 'Saves this idea to your workspace'} class={`pin-button${pinned ? ' is-pinned' : ''}`} type="button" disabled={pinned} onClick={() => void pin()}>
        <span class="pin-mark" aria-hidden="true" />
        {pinned ? 'Pinned' : 'Pin'}
      </button>
      {chosen !== undefined && (
        <div class="idea-card-project">
          <label class="visually-hidden" for={`idea-project-${card.id}`}>
            Project to add this card to
          </label>
          <select id={`idea-project-${card.id}`} value={chosen.id} onChange={(event) => setProjectId(Number(event.currentTarget.value))}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
          <button data-hint="Adds this idea to the project chosen" class="button button-small" type="button" onClick={() => void addToProject()}>
            Add to project
          </button>
        </div>
      )}
      <button
        data-hint="Starts a project named for this idea, with the idea as its goal, this card as material and its linked contacts as partners"
        class="button button-small"
        type="button"
        onClick={() => void startProject()}
      >
        Start a project
      </button>
      {card.pictureId === null ? (
        own.length > 0 && (
          <label class="idea-card-picture-pick">
            <span>Put a picture on this card</span>
            <select value="" onChange={(chosen) => chosen.currentTarget.value !== '' && void picture(Number(chosen.currentTarget.value))}>
              <option value="">Choose one of your pictures</option>
              {own.map((entry) => (
                <option key={entry.id} value={String(entry.id)}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
        )
      ) : (
        <button data-hint="Takes the picture off this card. The picture stays in your pictures" class="button button-small" type="button" onClick={() => void picture(null)}>
          Remove the picture
        </button>
      )}
      <button data-hint={card.setAside ? 'Returns this card to the deck' : 'Moves this card out of the deck without removing it'} class="button button-small" type="button" onClick={() => void aside(!card.setAside)}>
        {card.setAside ? 'Bring back' : 'Set aside'}
      </button>
      {card.addedBy !== null && (
        <ConfirmButton label="Delete" confirmLabel="Confirm delete" describes={card.title} onConfirm={() => void removeIdeaCard(card.id)} />
      )}
    </div>
  );
}

function Card({ card, place, turned }: { card: IdeaCard; place: string; turned: Turn }) {
  const [status, setStatus] = useState('');
  const linked = contactsOfIdea(useContacts().contacts ?? [], card.id);
  return (
    <article class={`idea-card is-${turned}`} aria-label={`Idea card: ${card.title}`}>
      <p class="idea-card-top">
        <span>{card.theme}</span>
        <span>{place}</span>
      </p>
      <h3 class="idea-card-title">{card.title}</h3>
      {card.pictureId !== null && <img class="idea-card-picture" src={PICTURE_PATH(card.pictureId)} alt={`Picture on the card ${card.title}`} loading="lazy" />}
      {card.idea !== '' && <p class="idea-card-idea">{card.idea}</p>}
      <dl class="idea-card-grounds">
        {card.basis !== '' && (
          <div>
            <dt>What it rests on</dt>
            <dd>{card.basis}</dd>
          </div>
        )}
        {card.rule !== '' && (
          <div>
            <dt>What the state rules say</dt>
            <dd>{card.rule}</dd>
          </div>
        )}
      </dl>
      {linked.length > 0 && <p class="idea-card-contacts">Contacts: {linked.map((contact) => contact.name).join(', ')}</p>}
      <p class="idea-card-foot">
        <span>{card.addedBy !== null ? `Added by ${card.addedBy}` : card.origin !== '' ? `From the ${card.origin.toLowerCase()}` : 'An idea, not a plan'}</span>
        {card.path !== '' && (
          <a href={card.path} target={MAIN_WINDOW}>
            Open the figures
          </a>
        )}
      </p>
      <CardActions card={card} linked={linked} onStatus={setStatus} />
      <p class="form-status" role="status">
        {status}
      </p>
    </article>
  );
}

function AddCard({ deck, onAdded }: { deck: IdeaDeck; onAdded: (theme: string) => void }) {
  const [theme, setTheme] = useState(OWN_IDEAS_THEME);
  const [title, setTitle] = useState('');
  const [idea, setIdea] = useState('');
  const [status, setStatus] = useState('');

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter the idea in a few words.');
    if (!(await addIdeaCard({ theme, title, idea }))) return setStatus('The card was not added. Try again.');
    setTitle('');
    setIdea('');
    setStatus('Card added.');
    onAdded(theme);
  }

  return (
    <details class="company-more rolodex-add">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        Add a card of your own
      </summary>
      <form class="calendar-form" onSubmit={(event) => void add(event)}>
        <div class="field-row">
          <div class="field">
            <label for="idea-card-title">The idea, in a few words</label>
            <input id="idea-card-title" type="text" maxLength={LIMITS.ideaCardTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="idea-card-theme">Filed under</label>
            <select id="idea-card-theme" value={theme} onChange={(event) => setTheme(event.currentTarget.value)}>
              {deck.themes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="idea-card-idea">More about it (optional)</label>
          <textarea id="idea-card-idea" rows={3} maxLength={LIMITS.ideaCardText} value={idea} onInput={(event) => setIdea(event.currentTarget.value)} />
        </div>
        <p class="form-status" role="status">
          {status}
        </p>
        <button data-hint="Adds your own idea to the deck" class="button button-solid" type="submit">
          Add the card
        </button>
      </form>
    </details>
  );
}

export function IdeaRolodex() {
  const deck = useIdeaDeck();
  const [theme, setTheme] = useState('');
  const [index, setIndex] = useState(0);
  const [turned, setTurned] = useState<Turn>('still');
  const [typed, setTyped] = useState('');

  const tabs = deck === null ? [] : tabsOf(deck);
  const open = tabs.find((tab) => tab.theme === theme) ?? tabs.find((tab) => tab.cards > 0) ?? tabs[0];
  const cards = deck === null || open === undefined ? [] : cardsBehind(deck, open.theme);
  const at = Math.min(index, Math.max(0, cards.length - 1));
  const card = cards[at];

  useEffect(() => {
    if (index !== at) setIndex(at);
  }, [index, at]);

  if (deck === null || open === undefined) return null;

  function show(next: number, direction: Turn): void {
    setTurned(direction);
    setIndex(next);
  }

  function openTab(name: string): void {
    setTheme(name);
    show(0, 'forward');
  }

  const found = searchCards(deck, typed);

  function openCard(wanted: IdeaCard): void {
    const place = placeOf(deck!, wanted);
    setTheme(place.theme);
    show(place.index, 'forward');
  }

  function onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement).closest('input, textarea, select') !== null) return;
    if (event.key === 'ArrowRight') show(turn(at, cards.length, 1), 'forward');
    if (event.key === 'ArrowLeft') show(turn(at, cards.length, -1), 'back');
  }

  return (
    <section id="workspace-ideas" class="plate workspace-plate rolodex" onKeyDown={onKey}>
      <h2>Idea rolodex</h2>
      <p class="basis">
        {ideasOnHand(deck)} ideas, each with the figures or the rule it rests on. They come from the menus, the census figures, the state studies, the state rules and
        the shelved ideas list. A card is an idea, not a plan. Pin one, add it to a project, set it aside, or add your own.
      </p>
      <form class="search-row rolodex-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label class="visually-hidden" for="rolodex-search">
          Search every idea card by word
        </label>
        <input id="rolodex-search" type="search" maxLength={LIMITS.searchText} placeholder="Search the idea cards" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
        {typed !== '' && (
          <button data-hint="Clears the search" class="button" type="button" onClick={() => setTyped('')}>
            Clear
          </button>
        )}
      </form>
      {typed.trim() !== '' && (
        <div class="rolodex-found">
          <p class="rolodex-found-count" role="status">
            {found.length === 0 ? 'No card has these words.' : `${found.length} ${found.length === 1 ? 'card has' : 'cards have'} these words. Choose one to turn to it.`}
          </p>
          <ul>
            {found.map((match) => (
              <li key={match.id}>
                <button data-hint="Turns the rolodex to this card" class="rolodex-found-card" type="button" onClick={() => openCard(match)}>
                  <span>{match.title}</span>
                  <span class="rolodex-found-theme">{match.setAside ? SET_ASIDE_TAB : match.theme}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div class="rolodex-tabs" role="group" aria-label="Idea cards by subject">
        {tabs.map((tab) => (
          <button key={tab.theme} type="button" class="rolodex-tab" aria-pressed={tab.theme === open.theme} onClick={() => openTab(tab.theme)}>
            <span>{tab.theme}</span>
            <span class="rolodex-tab-count">{tab.cards}</span>
          </button>
        ))}
      </div>
      <div class="rolodex-stage">
        <span class="rolodex-leaf rolodex-leaf-far" aria-hidden="true" />
        <span class="rolodex-leaf" aria-hidden="true" />
        {card === undefined ? (
          <p class="empty rolodex-empty">{open.theme === OWN_IDEAS_THEME ? 'No cards of your own yet. Add the first one below.' : 'No cards here.'}</p>
        ) : (
          <Card key={card.id} card={card} place={`Card ${at + 1} of ${cards.length}`} turned={turned} />
        )}
      </div>
      <div class="rolodex-turn">
        <button data-hint="Turns to the card before" class="button" type="button" disabled={cards.length < 2} onClick={() => show(turn(at, cards.length, -1), 'back')}>
          Previous card
        </button>
        <button data-hint="Turns to a card picked at random" class="button" type="button" disabled={cards.length < 2} onClick={() => show(anotherCard(at, cards.length, Math.random()), 'forward')}>
          Any card
        </button>
        <button data-hint="Turns to the card after" class="button" type="button" disabled={cards.length < 2} onClick={() => show(turn(at, cards.length, 1), 'forward')}>
          Next card
        </button>
      </div>
      <AddCard
        deck={deck}
        onAdded={(name) => {
          setTheme(name);
          show(LIMITS.ideaCards, 'forward');
        }}
      />
    </section>
  );
}
