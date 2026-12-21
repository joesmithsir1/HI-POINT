import { useEffect, useRef, useState } from 'preact/hooks';
import { CONTACT_TEXT_FIELDS, LIMITS, type Contact, type ContactInput } from '../../../src/shared/api';
import { BLANK_CONTACT, inputOf, kindChoices, validate, withKind, withoutKind } from '../contacts';
import { addContact, removeContact, saveContact } from '../contacts-store';
import { ConfirmButton } from './ConfirmButton';

export type ContactEdit = { kind: 'new' } | { kind: 'edit'; contact: Contact };

const LABELS: Record<(typeof CONTACT_TEXT_FIELDS)[number], string> = {
  role: 'What they do',
  organization: 'Where they work',
  phone: 'Phone',
  email: 'Email',
  website: 'Website, starting with https://',
  address: 'Address',
  other: 'Other ways to reach them',
};

function Form({ contact, contacts, onClose }: { contact?: Contact; contacts: Contact[]; onClose: () => void }) {
  const [input, setInput] = useState<ContactInput>(() => (contact === undefined ? BLANK_CONTACT : inputOf(contact)));
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (key: Exclude<keyof ContactInput, 'kinds'>, value: string): void => setInput((current) => ({ ...current, [key]: value }));
  const full = input.kinds.length >= LIMITS.kindsPerContact;

  function addKind(kind: string): void {
    setInput((current) => ({ ...current, kinds: withKind(current.kinds, kind).slice(0, LIMITS.kindsPerContact) }));
    setTyped('');
  }

  async function submit(submitted: Event): Promise<void> {
    submitted.preventDefault();
    const kinds = typed.trim() === '' ? input.kinds : withKind(input.kinds, typed).slice(0, LIMITS.kindsPerContact);
    const problem = validate(input);
    if (problem !== '') return setStatus(problem);
    setBusy(true);
    const saved = contact === undefined ? await addContact({ ...input, kinds }) : await saveContact(contact.id, { ...input, kinds });
    setBusy(false);
    if (saved) onClose();
    else setStatus('This was not saved. Try again.');
  }

  async function remove(): Promise<void> {
    if (contact === undefined) return;
    setBusy(true);
    const removed = await removeContact(contact.id);
    setBusy(false);
    if (removed) onClose();
    else setStatus('This was not removed. Try again.');
  }

  return (
    <form onSubmit={(submitted) => void submit(submitted)}>
      <div class="field">
        <label for="contact-name">Name</label>
        <input id="contact-name" type="text" maxLength={LIMITS.contactField} value={input.name} onInput={(event) => change('name', event.currentTarget.value)} />
      </div>
      {CONTACT_TEXT_FIELDS.map((key) => (
        <div class="field" key={key}>
          <label for={`contact-${key}`}>{LABELS[key]} (optional)</label>
          <input id={`contact-${key}`} type="text" maxLength={LIMITS.contactField} value={input[key]} onInput={(event) => change(key, event.currentTarget.value)} />
        </div>
      ))}
      <fieldset class="contact-kinds-field">
        <legend>Filed under (optional)</legend>
        {input.kinds.length > 0 && (
          <ul class="contact-kinds">
            {input.kinds.map((kind) => (
              <li key={kind}>
                <button data-hint="Takes this contact out of this kind" class="contact-kind is-on" type="button" onClick={() => setInput((current) => ({ ...current, kinds: withoutKind(current.kinds, kind) }))}>
                  {kind} <span aria-hidden="true">×</span>
                  <span class="visually-hidden">, remove</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!full && (
          <>
            <ul class="contact-kinds">
              {kindChoices(contacts, input.kinds).map((kind) => (
                <li key={kind}>
                  <button data-hint="Files this contact under this kind" class="contact-kind" type="button" onClick={() => addKind(kind)}>
                    {kind}
                  </button>
                </li>
              ))}
            </ul>
            <div class="add-row">
              <label class="visually-hidden" for="contact-kind">
                A new kind
              </label>
              <input id="contact-kind" type="text" maxLength={LIMITS.contactKind} placeholder="A new kind, such as Glassblower" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
              <button data-hint="Adds the kind you typed" class="button button-small" type="button" onClick={() => addKind(typed)}>
                Add the kind
              </button>
            </div>
          </>
        )}
      </fieldset>
      <div class="field">
        <label for="contact-note">Notes (optional)</label>
        <textarea id="contact-note" rows={5} maxLength={LIMITS.contactNote} value={input.note} onInput={(event) => change('note', event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="sheet-actions">
        <button data-hint="Saves this contact" class="button button-solid" type="submit" disabled={busy}>
          Save
        </button>
        <button data-hint="Closes without saving" class="button" type="button" onClick={onClose}>
          Cancel
        </button>
        {contact !== undefined && <ConfirmButton label="Remove this contact" confirmLabel="Confirm removal" describes={contact.name} onConfirm={() => void remove()} />}
      </div>
    </form>
  );
}

export function ContactEditor({ edit, contacts, onClose }: { edit: ContactEdit | null; contacts: Contact[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (edit !== null && !element.open) element.showModal();
    if (edit === null && element.open) element.close();
  }, [edit]);

  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="contact-editor-title" onClose={onClose}>
      {edit !== null && (
        <div class="sheet-body">
          <h2 id="contact-editor-title">{edit.kind === 'new' ? 'Add a contact' : 'Edit this contact'}</h2>
          <p class="basis">Contacts are yours. Nobody else sees them unless you send a copy.</p>
          <Form key={edit.kind === 'edit' ? edit.contact.id : 'new'} contact={edit.kind === 'edit' ? edit.contact : undefined} contacts={contacts} onClose={onClose} />
        </div>
      )}
    </dialog>
  );
}
