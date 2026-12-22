import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Organization } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { addToPotentialCollaborators, listAddText } from '../lists-store';
import { grouped, linked, listEntry, offices, pinInput, search } from '../organizations';
import { useOrganizations } from '../organizations-store';
import { OrganizationEditor, type OrganizationEdit } from './OrganizationEditor';
import { alreadySaved, fromOrganization } from '../contacts';
import { addContact, useContacts } from '../contacts-store';
import { usePhone } from '../phone';
import { slugOf } from '../trail';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

function Linked({ text }: { text: string }) {
  return (
    <>
      {linked(text).map((part, index) =>
        part.href === null ? (
          part.text
        ) : (
          <a class="organization-contact" key={index} href={part.href}>
            {part.text}
          </a>
        ),
      )}
    </>
  );
}

function Entry({ organization, onEdit }: { organization: Organization; onEdit: (organization: Organization) => void }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const { contacts } = useContacts();
  const input = fromOrganization(organization);
  const saved = alreadySaved(contacts ?? [], input);

  async function toContacts(): Promise<void> {
    setBusy(true);
    const added = await addContact(input);
    setBusy(false);
    setStatus(added ? 'Saved to your contacts in the workspace.' : 'This was not saved. Try again.');
  }

  async function toList(): Promise<void> {
    setBusy(true);
    const result = await addToPotentialCollaborators(listEntry(organization));
    setBusy(false);
    setStatus(listAddText(result));
  }

  return (
    <details class="company-more directory-entry">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        <span class="directory-name">
          {organization.name}
          {organization.place !== '' && <span class="directory-group">{organization.place}</span>}
        </span>
      </summary>
      <div class="organization-body">
        {organization.about !== '' && <p>{organization.about}</p>}
        <dl class="panel-facts directory-facts organization-facts">
          {organization.phone !== '' && [
            <dt key="phone-label">Phone</dt>,
            <dd key="phone">
              <Linked text={organization.phone} />
            </dd>,
          ]}
          {organization.email !== '' && [
            <dt key="email-label">Email</dt>,
            <dd key="email">
              <Linked text={organization.email} />
            </dd>,
          ]}
        </dl>
        {organization.link !== '' && (
          <p>
            <a class="organization-link" href={organization.link} target="_blank" rel="noreferrer noopener">
              Open the website
            </a>
          </p>
        )}
        {organization.source !== '' && <p class="company-source">Source: {organization.source}</p>}
        {organization.updatedAt !== null && (
          <p class="company-changed">
            Last changed by {organization.updatedBy} on {centralDate(organization.updatedAt)}.
          </p>
        )}
        <div class="organization-actions">
          {organization.kind !== 'government' && (
            <button
              data-hint="Adds this to your Potential collaborators list in the workspace"
              class="button button-small"
              type="button"
              disabled={busy}
              aria-label={`Add to potential collaborators: ${organization.name}`}
              onClick={() => void toList()}
            >
              Add to collaborators
            </button>
          )}
          <button
            data-hint={saved ? 'This is already in your contacts' : 'Saves this to your contacts in the workspace, with its phone, email and website'}
            class="button button-small"
            type="button"
            disabled={busy || saved || contacts === null}
            aria-label={`Save to contacts: ${organization.name}`}
            onClick={() => void toContacts()}
          >
            {saved ? 'In your contacts' : 'Save to contacts'}
          </button>
          <PinButton item={pinInput(organization)} />
          <button data-hint="Changes this entry. The change is recorded with your name and the date" class="button button-small" type="button" aria-label={`Edit: ${organization.name}`} onClick={() => onEdit(organization)}>
            Edit
          </button>
        </div>
        <p class="organization-status" role="status">
          {status}
        </p>
      </div>
    </details>
  );
}

export function Organizations({ show }: { show: 'groups' | 'offices' }) {
  const { organizations, failed } = useOrganizations();
  const [typed, setTyped] = useState('');
  const phone = usePhone();
  const [edit, setEdit] = useState<OrganizationEdit | null>(null);
  if (failed) return <p class="notice">The organizations did not load. Reload this page.</p>;
  if (organizations === null) return <p class="empty">Loading the organizations.</p>;
  const shown = show === 'offices' ? offices(organizations) : organizations.filter((organization) => organization.kind !== 'government');
  const found = search(shown, typed);
  const groups = grouped(found);
  const onEdit = (organization: Organization): void => setEdit({ kind: 'edit', organization });
  const plate = (group: (typeof groups)[number]): ComponentChildren => (
    <section class="plate panel-kind" key={group.kind} aria-label={group.title}>
      <h2>
        {group.title} <span class="organization-total">{group.organizations.length}</span>
      </h2>
      {group.organizations.map((organization) => (
        <Entry key={organization.id} organization={organization} onEdit={onEdit} />
      ))}
    </section>
  );
  const drill = phone && show === 'groups' && typed.trim() === '';
  return (
    <div class="organizations">
      <WhenClosed>
        <div class="reference-tools">
          <p class="basis">
            {shown.length} {show === 'offices' ? 'offices' : 'groups'}. Each contact is the one published on its own page or by the named source.
            {show === 'offices' ? ' These are offices to deal with, kept apart from the groups to work with.' : ''}
          </p>
          <div class="search-row directory-search" role="search">
            <label class="visually-hidden" for="organization-search">
              {show === 'offices' ? 'Search offices' : 'Search organizations'}
            </label>
            <input id="organization-search" type="search" placeholder="Search a name, place or topic" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
          </div>
          <button data-hint={show === 'offices' ? 'Adds an office to this list' : 'Adds an organization to this list'} class="button button-small" type="button" onClick={() => setEdit({ kind: 'new', section: show === 'offices' ? 'government' : 'community' })}>
            {show === 'offices' ? 'Add an office' : 'Add an organization'}
          </button>
        </div>
      </WhenClosed>
      {found.length === 0 && <p class="empty">Nothing matches. Clear the search.</p>}
      {show === 'groups' && !drill && <div class="reference-grid">{groups.map(plate)}</div>}
      {drill && (
        <Screens label="Organizations">
          {groups.map((group) => (
            <Screen key={group.kind} id={slugOf(group.kind)} title={group.title} figure={String(group.organizations.length)} detail={group.organizations.map((organization) => organization.name).join(', ')}>
              {plate(group)}
            </Screen>
          ))}
        </Screens>
      )}
      {show === 'offices' && found.length > 0 && (
        <section class="plate panel-kind organization-offices" aria-label="Government offices and authorities">
          {found.map((organization) => (
            <Entry key={organization.id} organization={organization} onEdit={onEdit} />
          ))}
        </section>
      )}
      <OrganizationEditor edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
