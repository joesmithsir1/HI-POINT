import { useState } from 'preact/hooks';
import type { CannabisTie, Organization } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { addToPotentialCollaborators, listAddText } from '../lists-store';
import { TIE_TITLES, grouped, linked, listEntry, pinInput, search, tieCounts, type OrganizationGroup } from '../organizations';
import { useOrganizations } from '../organizations-store';
import { OrganizationEditor, type OrganizationEdit } from './OrganizationEditor';
import { alreadySaved, fromOrganization } from '../contacts';
import { addContact, useContacts } from '../contacts-store';
import { PinButton } from './PinButton';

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
        <span class={`ally-square is-${organization.tie === '' ? 'office' : organization.tie}`} aria-hidden="true" />
        <span class="directory-name">
          {organization.name}
          {organization.place !== '' && <span class="directory-group">{organization.place}</span>}
        </span>
      </summary>
      <div class="organization-body">
        {organization.about !== '' && <p>{organization.about}</p>}
        <dl class="panel-facts directory-facts organization-facts">
          {organization.tie !== '' && [
            <dt key="tie-label">Cannabis</dt>,
            <dd key="tie">{organization.tieText === '' ? TIE_TITLES[organization.tie] : organization.tieText}</dd>,
          ]}
          {organization.wayIn !== '' && [
            <dt key="way-label">How to start</dt>,
            <dd key="way">{organization.wayIn}</dd>,
          ]}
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

function Group({ group, open, choose, onEdit }: { group: OrganizationGroup; open: boolean; choose: () => void; onEdit: (organization: Organization) => void }) {
  const id = `allies-${group.kind}`;
  return (
    <li class={open ? 'is-open' : undefined}>
      <h2>
        <button type="button" class="price-group" aria-expanded={open} aria-controls={id} data-hint={open ? 'Closes this list' : 'Shows each one, with its contact and how to start'} onClick={choose}>
          <span class="price-type">{group.title}</span>
          <span class="price-squares" aria-hidden="true">
            {group.kind !== 'government' && group.organizations.map((organization) => <span key={organization.id} class={`ally-square is-${organization.tie === '' ? 'unknown' : organization.tie}`} />)}
          </span>
          <span class="price-standing">{group.organizations.length}</span>
          <span class="fit-mark" aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div class="ally-entries" id={id}>
          {group.organizations.map((organization) => (
            <Entry key={organization.id} organization={organization} onEdit={onEdit} />
          ))}
        </div>
      )}
    </li>
  );
}

export function Organizations() {
  const { organizations, failed } = useOrganizations();
  const [typed, setTyped] = useState('');
  const [tie, setTie] = useState<CannabisTie>('');
  const [open, setOpen] = useState('');
  const [edit, setEdit] = useState<OrganizationEdit | null>(null);
  if (failed) return <p class="notice">The allies did not load. Reload this page.</p>;
  if (organizations === null) return <p class="empty">Loading the allies.</p>;
  const searching = typed.trim() !== '';
  const matching = search(organizations, typed);
  const groups = grouped(tie === '' ? matching : matching.filter((organization) => organization.tie === tie && organization.kind !== 'government'));
  const onEdit = (organization: Organization): void => setEdit({ kind: 'edit', organization });
  return (
    <div class="organizations">
      <div class="reference-tools">
        <div class="search-row directory-search" role="search">
          <label class="visually-hidden" for="organization-search">
            Search allies and offices
          </label>
          <input id="organization-search" type="search" placeholder="Search a name, place or topic" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
        </div>
        <button data-hint="Adds a person, organization or office to this list" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new', section: 'community' })}>
          Add one
        </button>
      </div>
      <section class="plate allies" aria-label="Allies by type">
        <div class="ally-ties" role="group" aria-label="Show by connection to cannabis">
          {tieCounts(matching).map((each) => (
            <button
              key={each.tie}
              type="button"
              class="ally-tie"
              aria-pressed={tie === each.tie}
              data-hint={tie === each.tie ? 'Shows everyone again' : 'Shows only these'}
              onClick={() => setTie(tie === each.tie ? '' : each.tie)}
            >
              <span class={`ally-square is-${each.tie}`} aria-hidden="true" />
              {TIE_TITLES[each.tie]} <b>{each.total}</b>
            </button>
          ))}
        </div>
        {groups.length === 0 && <p class="empty">Nothing matches. Clear the search.</p>}
        <ul class="price-groups">
          {groups.map((group) => (
            <Group key={group.kind} group={group} open={searching || open === group.kind} choose={() => setOpen(open === group.kind ? '' : group.kind)} onEdit={onEdit} />
          ))}
        </ul>
        <p class="fit-note">One square is one person or organization. Each contact is the one published on its own page or by the named source.</p>
      </section>
      <OrganizationEditor edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
