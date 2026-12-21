import { useState } from 'preact/hooks';
import type { Organization } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { addToPotentialCollaborators, listAddText } from '../lists-store';
import { grouped, linked, listEntry, offices, pinInput, search } from '../organizations';
import { useOrganizations } from '../organizations-store';
import { OrganizationEditor, type OrganizationEdit } from './OrganizationEditor';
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

export function Organizations() {
  const { organizations, failed } = useOrganizations();
  const [typed, setTyped] = useState('');
  const [edit, setEdit] = useState<OrganizationEdit | null>(null);
  if (failed) return <p class="notice">The organizations did not load. Reload this page.</p>;
  if (organizations === null) return <p class="empty">Loading the organizations.</p>;
  const found = search(organizations, typed);
  const groups = grouped(found);
  const government = offices(found);
  const onEdit = (organization: Organization): void => setEdit({ kind: 'edit', organization });
  return (
    <div class="organizations">
      <p class="directory-basis">
        {organizations.length - offices(organizations).length} groups and {offices(organizations).length} government offices. Each contact is the one published on its own page or by the named source.
      </p>
      <div class="search-row directory-search" role="search">
        <label class="visually-hidden" for="organization-search">
          Search organizations and offices
        </label>
        <input id="organization-search" type="search" placeholder="Search a name, place or topic" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
      </div>
      {found.length === 0 && <p class="empty">Nothing matches. Clear the search.</p>}
      {groups.map((group) => (
        <div class="panel-kind" key={group.kind}>
          <h5>
            {group.title} <span class="organization-total">{group.organizations.length}</span>
          </h5>
          {group.organizations.map((organization) => (
            <Entry key={organization.id} organization={organization} onEdit={onEdit} />
          ))}
        </div>
      ))}
      {government.length > 0 && (
        <div class="panel-kind organization-offices">
          <h5>
            Government offices and authorities <span class="organization-total">{government.length}</span>
          </h5>
          <p class="directory-basis">Kept apart from the groups above. These are offices to deal with, not groups to work with.</p>
          {government.map((organization) => (
            <Entry key={organization.id} organization={organization} onEdit={onEdit} />
          ))}
        </div>
      )}
      <button data-hint="Adds an organization or office to this list" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new' })}>
        Add an organization
      </button>
      <OrganizationEditor edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
