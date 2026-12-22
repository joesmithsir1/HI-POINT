import { useState } from 'preact/hooks';
import { PutOnDesk } from './PutOnDesk';
import { LIMITS, type ListKind, type WorkList, type WorkListItem } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { progress } from '../cycle';
import { entryCount, filledFields, kindText, LIST_KINDS, listGrid, type ListField, type ListKindText } from '../lists';
import { changeLists, sendCopy, useLists } from '../lists-store';
import { ConfirmButton } from './ConfirmButton';
import { Exportable } from './Exportable';
import { SendCopy } from './SendCopy';

type Draft = Record<'name' | ListField, string>;

const BLANK: Draft = { name: '', about: '', contact: '', place: '', held: '', attendance: '', audience: '', link: '', note: '' };

function ItemForm({ id, text, start, button, hint, onSave, onCancel }: { id: string; text: ListKindText; start: Draft; button: string; hint: string; onSave: (draft: Draft) => Promise<boolean>; onCancel?: () => void }) {
  const [draft, setDraft] = useState(start);
  const [status, setStatus] = useState('');

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (draft.name.trim() === '') return setStatus(`Enter the ${text.name.toLowerCase()}.`);
    if (await onSave(draft)) {
      setStatus('');
      if (onCancel === undefined) setDraft(BLANK);
    } else {
      setStatus('This was not saved. A link must start with https://.');
    }
  }

  const field = (key: 'name' | ListField, label: string) => (
    <div class="field" key={key}>
      <label for={`${id}-${key}`}>{label}</label>
      {key === 'note' ? (
        <textarea id={`${id}-${key}`} rows={2} maxLength={LIMITS.listNote} value={draft[key]} onInput={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })} />
      ) : (
        <input
          id={`${id}-${key}`}
          type="text"
          inputMode={key === 'link' ? 'url' : undefined}
          maxLength={LIMITS.listText}
          placeholder={key === 'link' ? 'https://' : undefined}
          value={draft[key]}
          onInput={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })}
        />
      )}
    </div>
  );

  return (
    <form class="list-form" onSubmit={(event) => void save(event)}>
      {field('name', text.name)}
      <div class="list-form-fields">{text.fields.map(([key, label]) => field(key, label))}</div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint={hint} class="button button-solid" type="submit">
          {button}
        </button>
        {onCancel !== undefined && (
          <button data-hint="Closes this without saving" class="button" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ItemRow({ list, item, text }: { list: WorkList; item: WorkListItem; text: ListKindText }) {
  const [editing, setEditing] = useState(false);
  const path = `/${list.id}/items/${item.id}`;

  if (editing) {
    const { id: _, doneAt: __, ...start } = item;
    return (
      <li class="item">
        <ItemForm
          id={`list-item-${item.id}`}
          text={text}
          start={start}
          button="Save"
          hint="Saves these changes"
          onCancel={() => setEditing(false)}
          onSave={async (draft) => {
            const saved = await changeLists('PATCH', path, draft);
            if (saved) setEditing(false);
            return saved;
          }}
        />
      </li>
    );
  }

  return (
    <li class={`item${item.doneAt === null ? '' : ' is-done'}`}>
      <label class="item-check">
        <input type="checkbox" checked={item.doneAt !== null} onChange={(event) => void changeLists('PATCH', path, { done: event.currentTarget.checked })} />
        <span class="item-title">{item.name}</span>
      </label>
      <p class="item-meta">
        {text.done}: {item.doneAt === null ? 'No' : centralDate(item.doneAt)}
      </p>
      <dl class="list-facts">
        {filledFields(item, list.kind).map(([key, label, value]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              {key === 'link' ? (
                <a href={value} target="_blank" rel="noopener noreferrer">
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div class="item-actions list-item-actions">
        <button data-hint="Changes this entry" class="button button-small" type="button" onClick={() => setEditing(true)}>
          Edit
        </button>
        <ConfirmButton label="Remove" confirmLabel="Confirm" describes={item.name} onConfirm={() => void changeLists('DELETE', path)} />
      </div>
    </li>
  );
}

function ListCard({ list }: { list: WorkList }) {
  const text = kindText(list.kind);
  const [title, setTitle] = useState(list.title);
  const done = list.items.filter((item) => item.doneAt !== null).length;
  const tally = progress(done, list.items.length);

  return (
    <details class="company-more work-list">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        <span class="work-list-title">{list.title}</span>
        <span class="work-list-count">{entryCount(list.items.length, list.kind)}</span>
      </summary>
      {list.copiedFrom !== '' && (
        <p class="copy-mark">
          Copy sent by {list.copiedFrom}, {centralDate(list.createdAt)}
        </p>
      )}
      <PutOnDesk offer={{ kind: 'list', refKey: String(list.id), title: list.title }} />
      {list.items.length > 0 && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={`${text.done}: ${tally.label}`} />
          <span>
            {text.done}: {tally.label}
          </span>
        </div>
      )}
      {list.items.length === 0 ? (
        <p class="empty">This list is empty.</p>
      ) : (
        <Exportable title={`${text.title}: ${list.title}`} rows={() => Promise.resolve(listGrid(list))}>
          <ul class="items">
            {list.items.map((item) => (
              <ItemRow key={item.id} list={list} item={item} text={text} />
            ))}
          </ul>
        </Exportable>
      )}
      <details class="company-more list-part">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          {text.add}
        </summary>
        <ItemForm id={`list-${list.id}-new`} text={text} start={BLANK} button="Add" hint="Adds this entry to the list" onSave={(draft) => changeLists('POST', `/${list.id}/items`, draft)} />
      </details>
      <details class="company-more list-part">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Send a copy of this list
        </summary>
        <p class="basis">The other person gets their own copy to change. This list stays as it is.</p>
        <SendCopy
          id={`list-${list.id}-send`}
          hint="Sends a separate copy of this list to that person"
          onSend={async (accountId) => {
            const to = await sendCopy(`/api/lists/${list.id}/send`, accountId);
            return to === null ? null : `A copy of this list was sent to ${to}.`;
          }}
        />
      </details>
      <details class="company-more list-part">
        <summary>
          <span class="company-more-mark" aria-hidden="true" />
          Rename or delete this list
        </summary>
        <form
          class="add-row"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim() !== '') void changeLists('PATCH', `/${list.id}`, { title });
          }}
        >
          <label class="visually-hidden" for={`list-${list.id}-title`}>
            List name
          </label>
          <input id={`list-${list.id}-title`} type="text" maxLength={LIMITS.listTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
          <button data-hint="Saves the new name of this list" class="button button-solid" type="submit">
            Rename
          </button>
        </form>
        <ConfirmButton label="Delete this list" confirmLabel="Delete for good. This cannot be undone" describes={list.title} onConfirm={() => void changeLists('DELETE', `/${list.id}`)} />
      </details>
    </details>
  );
}

function KindGroup({ text, lists, loaded }: { text: ListKindText; lists: WorkList[]; loaded: boolean }) {
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('');

  async function start(event: Event, kind: ListKind): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a name for the list.');
    if (await changeLists('POST', '', { kind, title })) {
      setTitle('');
      setStatus('');
    } else {
      setStatus('The list was not started. Try again.');
    }
  }

  return (
    <section class="list-group" aria-labelledby={`lists-${text.kind}`}>
      <h3 id={`lists-${text.kind}`}>{text.title}</h3>
      <p class="basis">{text.basis}</p>
      {loaded && lists.length === 0 && <p class="empty">{text.empty}</p>}
      {lists.map((list) => (
        <ListCard key={list.id} list={list} />
      ))}
      <form class="add-row" onSubmit={(event) => void start(event, text.kind)}>
        <label class="visually-hidden" for={`new-list-${text.kind}`}>
          {text.newList}
        </label>
        <input id={`new-list-${text.kind}`} type="text" maxLength={LIMITS.listTitle} placeholder={text.newList} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
        <button data-hint="Starts an empty list with this name" class="button button-solid" type="submit">
          Start a list
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
    </section>
  );
}

export function WorkLists() {
  const lists = useLists();
  return (
    <section id="workspace-lists" class="plate workspace-plate work-lists">
      <h2>Lists</h2>
      <div class="list-groups">
        {LIST_KINDS.map((text) => (
          <KindGroup key={text.kind} text={text} loaded={lists !== null} lists={(lists ?? []).filter((list) => list.kind === text.kind)} />
        ))}
      </div>
    </section>
  );
}
