import { useEffect, useRef, useState } from 'preact/hooks';
import { CANNABIS_TIES, LIMITS, ORGANIZATION_KINDS, type Organization, type OrganizationInput, type OrganizationKind } from '../../../src/shared/api';
import { KIND_TITLES, TIE_TITLES } from '../organizations';
import { addOrganization, removeOrganization, saveOrganization } from '../organizations-store';
import { ConfirmButton } from './ConfirmButton';

export type OrganizationEdit = { kind: 'new'; section?: OrganizationKind } | { kind: 'edit'; organization: Organization };

const BLANK: OrganizationInput = { kind: 'community', name: '', about: '', place: '', phone: '', email: '', link: '', source: '', tie: 'unknown', tieText: '', wayIn: '' };

const TEXT_FIELDS: Array<[Exclude<keyof OrganizationInput, 'kind' | 'name' | 'tie'>, string]> = [
  ['about', 'What it is and does'],
  ['place', 'Address'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['link', 'Website, starting with https://'],
  ['tieText', 'Its connection to cannabis'],
  ['wayIn', 'How to start'],
  ['source', 'Source'],
];

function Form({ organization, section, onClose }: { organization?: Organization; section?: OrganizationKind; onClose: () => void }) {
  const [input, setInput] = useState<OrganizationInput>(() =>
    organization === undefined
      ? { ...BLANK, kind: section ?? BLANK.kind }
      : {
          kind: organization.kind,
          name: organization.name,
          about: organization.about,
          place: organization.place,
          phone: organization.phone,
          email: organization.email,
          link: organization.link,
          source: organization.source,
          tie: organization.tie,
          tieText: organization.tieText,
          wayIn: organization.wayIn,
        },
  );
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (key: keyof OrganizationInput, value: string): void => setInput((current) => ({ ...current, [key]: value }));

  async function submit(submitted: Event): Promise<void> {
    submitted.preventDefault();
    if (input.name.trim() === '') return setStatus('Enter the name.');
    if (input.link !== '' && !/^https:\/\/\S+$/.test(input.link)) return setStatus('The website must start with https://');
    setBusy(true);
    const saved = organization === undefined ? await addOrganization(input) : await saveOrganization(organization.id, input);
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (organization === undefined) return;
    setBusy(true);
    const removed = await removeOrganization(organization.id);
    setBusy(false);
    if (removed) onClose();
    else setStatus('This was not removed. Try again.');
  }

  return (
    <form onSubmit={(submitted) => void submit(submitted)}>
      <div class="field">
        <label for="organization-kind">Section</label>
        <select id="organization-kind" value={input.kind} onChange={(chosen) => change('kind', chosen.currentTarget.value as OrganizationKind)}>
          {ORGANIZATION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_TITLES[kind]}
            </option>
          ))}
        </select>
      </div>
      {input.kind !== 'government' && (
        <div class="field">
          <label for="organization-tie">Cannabis</label>
          <select id="organization-tie" value={input.tie === '' ? 'unknown' : input.tie} onChange={(chosen) => change('tie', chosen.currentTarget.value)}>
            {CANNABIS_TIES.map((tie) => (
              <option key={tie} value={tie}>
                {TIE_TITLES[tie]}
              </option>
            ))}
          </select>
        </div>
      )}
      <div class="field">
        <label for="organization-name">Name</label>
        <input id="organization-name" type="text" maxLength={LIMITS.listText} value={input.name} onInput={(typed) => change('name', typed.currentTarget.value)} />
      </div>
      {TEXT_FIELDS.map(([key, label]) => (
        <div class="field" key={key}>
          <label for={`organization-${key}`}>{label} (optional)</label>
          <input id={`organization-${key}`} type="text" maxLength={LIMITS.listText} value={input[key]} onInput={(typed) => change(key, typed.currentTarget.value)} />
        </div>
      ))}
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="sheet-actions">
        <button data-hint="Saves the change with your name and the date" class="button button-solid" type="submit" disabled={busy}>
          Save
        </button>
        <button data-hint="Closes without saving" class="button" type="button" onClick={onClose}>
          Cancel
        </button>
        {organization !== undefined && <ConfirmButton label="Remove this entry" confirmLabel="Confirm removal" describes={organization.name} onConfirm={() => void remove()} />}
      </div>
    </form>
  );
}

export function OrganizationEditor({ edit, onClose }: { edit: OrganizationEdit | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (edit !== null && !element.open) element.showModal();
    if (edit === null && element.open) element.close();
  }, [edit]);

  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="organization-editor-title" onClose={onClose}>
      {edit !== null && (
        <div class="sheet-body">
          <h2 id="organization-editor-title">{edit.kind === 'new' ? 'Add an ally or office' : 'Edit this entry'}</h2>
          <p class="basis">The wording you replace or remove is kept on record, with your name and the date.</p>
          <Form key={edit.kind === 'edit' ? edit.organization.id : 'new'} organization={edit.kind === 'edit' ? edit.organization : undefined} section={edit.kind === 'new' ? edit.section : undefined} onClose={onClose} />
        </div>
      )}
    </dialog>
  );
}
