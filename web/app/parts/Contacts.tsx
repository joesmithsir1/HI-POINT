import { useState } from 'preact/hooks';
import { useDeskHands } from '../desk-context';
import { PutOnDesk } from './PutOnDesk';
import type { Contact } from '../../../src/shared/api';
import { ALPHABET, headline, kindsInUse, lettersUsed, partnerInput, phoneHref, pinInput, search } from '../contacts';
import { linkIdea, sendContact, unlinkIdea, useContacts } from '../contacts-store';
import { useIdeaDeck } from '../idea-cards-store';
import { changeProject, useProjects } from '../projects-store';
import { ContactEditor, type ContactEdit } from './ContactEditor';
import { PinButton } from './PinButton';
import { SendCopy } from './SendCopy';

const PATH = '/workspace';

function Use({ contact }: { contact: Contact }) {
  const projects = useProjects();
  const deck = useIdeaDeck();
  const [project, setProject] = useState('');
  const inProject = useDeskHands()?.inProject === true;
  const [idea, setIdea] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const open = (projects ?? []).filter((candidate) => !candidate.archived);
  const cards = (deck?.cards ?? []).filter((card) => !card.setAside && !contact.ideas.some((linked) => linked.id === card.id));

  async function toProject(): Promise<void> {
    const chosen = open.find((candidate) => String(candidate.id) === project);
    if (chosen === undefined) return setStatus('Choose a project.');
    setBusy(true);
    const added = await changeProject(chosen.id, 'POST', '/partners', partnerInput(contact));
    setBusy(false);
    setStatus(added ? `Added to ${chosen.title} as a partner. It shows on that project’s board.` : 'This was not added. Try again.');
    if (added) setProject('');
  }

  async function toIdea(): Promise<void> {
    if (idea === '') return setStatus('Choose an idea.');
    setBusy(true);
    const linked = await linkIdea(contact.id, Number(idea));
    setBusy(false);
    setStatus(linked ? 'Linked to that idea card.' : 'This was not linked. Try again.');
    if (linked) setIdea('');
  }

  return (
    <div class="contact-use">
      {!inProject && (
        <div class="add-row">
          <label class="visually-hidden" for={`contact-project-${contact.id}`}>
            A project for {contact.name}
          </label>
          <select id={`contact-project-${contact.id}`} value={project} onChange={(event) => setProject(event.currentTarget.value)}>
            <option value="">{open.length === 0 ? 'No project yet' : 'Choose a project'}</option>
            {open.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.title}
              </option>
            ))}
          </select>
          <button data-hint="Adds this contact to the project’s partners, which also show on its desk" class="button button-small" type="button" disabled={busy || open.length === 0} onClick={() => void toProject()}>
            Add to the project
          </button>
        </div>
      )}
      <div class="add-row">
        <label class="visually-hidden" for={`contact-idea-${contact.id}`}>
          An idea for {contact.name}
        </label>
        <select id={`contact-idea-${contact.id}`} value={idea} onChange={(event) => setIdea(event.currentTarget.value)}>
          <option value="">Choose an idea card</option>
          {cards.map((card) => (
            <option key={card.id} value={card.id}>
              {card.title}
            </option>
          ))}
        </select>
        <button data-hint="Links this contact to the idea card, where the name then shows" class="button button-small" type="button" disabled={busy} onClick={() => void toIdea()}>
          Link to the idea
        </button>
      </div>
      {contact.ideas.length > 0 && (
        <ul class="contact-ideas">
          {contact.ideas.map((linked) => (
            <li key={linked.id}>
              <span>Idea: {linked.title}</span>
              <button data-hint="Removes the link to this idea card" class="button button-small" type="button" onClick={() => void unlinkIdea(contact.id, linked.id)}>
                Unlink
              </button>
            </li>
          ))}
        </ul>
      )}
      <SendCopy id={`contact-send-${contact.id}`} hint="Sends that person their own copy of this contact" onSend={(accountId) => sendContact(contact.id, accountId)} />
      <p class="form-status" role="status">
        {status}
      </p>
    </div>
  );
}

function Card({ contact, onEdit }: { contact: Contact; onEdit: () => void }) {
  const phone = phoneHref(contact.phone);
  return (
    <li class="contact-card">
      <header class="contact-card-head">
        <div>
          <h3 class="contact-name">{contact.name}</h3>
          {headline(contact) !== '' && <p class="contact-headline">{headline(contact)}</p>}
        </div>
        <PinButton item={pinInput(contact, PATH)} />
      </header>
      <PutOnDesk offer={{ kind: 'contact', refKey: String(contact.id), title: contact.name, pin: pinInput(contact, PATH), partner: partnerInput(contact) }} />
      {contact.kinds.length > 0 && (
        <ul class="contact-kinds">
          {contact.kinds.map((kind) => (
            <li key={kind} class="contact-kind is-label">
              {kind}
            </li>
          ))}
        </ul>
      )}
      <dl class="contact-reach">
        {contact.phone !== '' && (
          <div>
            <dt>Phone</dt>
            <dd>{phone === '' ? contact.phone : <a href={phone}>{contact.phone}</a>}</dd>
          </div>
        )}
        {contact.email !== '' && (
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
          </div>
        )}
        {contact.website !== '' && (
          <div>
            <dt>Website</dt>
            <dd>
              <a href={contact.website} target="_blank" rel="noreferrer">
                {contact.website.replace(/^https:\/\//, '')}
              </a>
            </dd>
          </div>
        )}
        {contact.address !== '' && (
          <div>
            <dt>Address</dt>
            <dd>{contact.address}</dd>
          </div>
        )}
        {contact.other !== '' && (
          <div>
            <dt>Also</dt>
            <dd>{contact.other}</dd>
          </div>
        )}
      </dl>
      {contact.note !== '' && <p class="contact-note">{contact.note}</p>}
      {contact.copiedFrom !== '' && <p class="copy-mark">Copy sent by {contact.copiedFrom}</p>}
      <div class="contact-actions">
        <button data-hint="Opens this contact to change it or remove it" class="button button-small" type="button" onClick={onEdit}>
          Edit
        </button>
      </div>
      <details class="company-more">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Use this contact
        </summary>
        <div class="company-more-body">
          <Use contact={contact} />
        </div>
      </details>
    </li>
  );
}

export function Contacts() {
  const { contacts, failed } = useContacts();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [letter, setLetter] = useState('');
  const [edit, setEdit] = useState<ContactEdit | null>(null);
  const all = contacts ?? [];
  const used = lettersUsed(all);
  const kinds = kindsInUse(all);
  const shown = search(all, { query, kind, letter });

  return (
    <section id="workspace-contacts" class="plate workspace-plate contacts" aria-labelledby="contacts-title">
      <header class="contacts-head">
        <h2 id="contacts-title">
          Contacts <span class="area-event-total">{all.length}</span>
        </h2>
        <button data-hint="Opens a blank contact to fill in" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new' })}>
          Add a contact
        </button>
      </header>
      {failed && contacts === null && <p class="notice">The contacts did not load. Reload this page.</p>}
      {contacts !== null && all.length === 0 && <p class="empty">No contacts yet. Add a person, or save one from Allies.</p>}
      {all.length > 0 && (
        <>
          <div class="contact-index" role="group" aria-label="Contacts by first letter">
            {ALPHABET.map((entry) => (
              <button
                key={entry}
                type="button"
                class="contact-letter"
                aria-pressed={letter === entry}
                disabled={!used.includes(entry)}
                aria-label={entry === '#' ? 'Names that start with a number or symbol' : `Names that start with ${entry}`}
                onClick={() => setLetter(letter === entry ? '' : entry)}
              >
                {entry}
              </button>
            ))}
          </div>
          <div class="contact-filters">
            <div class="field directory-search">
              <label for="contact-search">Search names, work, kinds and notes</label>
              <input id="contact-search" type="search" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
            </div>
            {kinds.length > 0 && (
              <ul class="contact-kinds" aria-label="Kinds of contact">
                {kinds.map((entry) => (
                  <li key={entry.kind}>
                    <button type="button" class={`contact-kind${kind === entry.kind ? ' is-on' : ''}`} aria-pressed={kind === entry.kind} onClick={() => setKind(kind === entry.kind ? '' : entry.kind)}>
                      {entry.kind} <span class="contact-kind-total">{entry.total}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p class="basis" role="status">
            {shown.length === all.length ? `All ${all.length} shown.` : `${shown.length} of ${all.length} shown.`}
          </p>
          {shown.length === 0 ? (
            <p class="empty">No contact matches. Clear the search, the kind or the letter.</p>
          ) : (
            <ul class="contact-cards">
              {shown.map((contact) => (
                <Card key={contact.id} contact={contact} onEdit={() => setEdit({ kind: 'edit', contact })} />
              ))}
            </ul>
          )}
        </>
      )}
      <ContactEditor edit={edit} contacts={all} onClose={() => setEdit(null)} />
    </section>
  );
}
