import { useState } from 'preact/hooks';
import { LIMITS, type Project, type ShoppingItem } from '../../../src/shared/api';
import { BLANK_SHOPPING, draftOf, lineCents, priceText, shoppingInput, shoppingSummary, shoppingTotals, siteOf, storeSearches, type ShoppingDraft } from '../outside';
import type { Change } from '../pages/ProjectPage';
import { ConfirmButton } from './ConfirmButton';

function Fields({ id, draft, onChange }: { id: string; draft: ShoppingDraft; onChange: (draft: ShoppingDraft) => void }) {
  const set = (key: keyof ShoppingDraft, value: string): void => onChange({ ...draft, [key]: value });
  return (
    <>
      <div class="field">
        <label for={`${id}-name`}>What to buy</label>
        <input id={`${id}-name`} type="text" maxLength={LIMITS.partnerField} value={draft.name} onInput={(event) => set('name', event.currentTarget.value)} />
      </div>
      <div class="field-row shopping-fields">
        <div class="field">
          <label for={`${id}-price`}>Price each (optional)</label>
          <input id={`${id}-price`} type="text" inputMode="decimal" placeholder="24.99" value={draft.price} onInput={(event) => set('price', event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for={`${id}-quantity`}>How many</label>
          <input id={`${id}-quantity`} type="text" inputMode="numeric" value={draft.quantity} onInput={(event) => set('quantity', event.currentTarget.value)} />
        </div>
      </div>
      <div class="field">
        <label for={`${id}-link`}>Store link (optional). Paste the address of the item’s page</label>
        <input id={`${id}-link`} type="text" inputMode="url" maxLength={LIMITS.path} value={draft.link} onInput={(event) => set('link', event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} type="text" maxLength={LIMITS.note} value={draft.note} onInput={(event) => set('note', event.currentTarget.value)} />
      </div>
    </>
  );
}

function Row({ item, change }: { item: ShoppingItem; change: Change }) {
  const [draft, setDraft] = useState<ShoppingDraft | null>(null);
  const [status, setStatus] = useState('');
  const bought = item.boughtAt !== null;
  const line = lineCents(item);

  async function save(): Promise<void> {
    const read = shoppingInput(draft!);
    if ('problem' in read) return setStatus(read.problem);
    if (await change('PATCH', `/shopping/${item.id}`, read.input)) {
      setDraft(null);
      setStatus('');
    } else setStatus('This was not saved. Try again.');
  }

  return (
    <li class={`item shopping-item${bought ? ' is-done' : ''}`}>
      <div class="shopping-line">
        <label class="item-check">
          <input type="checkbox" checked={bought} onChange={(event) => void change('PATCH', `/shopping/${item.id}`, { bought: event.currentTarget.checked })} />
          <span class="item-title">
            {item.name}
            {item.quantity > 1 && <span class="shopping-quantity"> × {item.quantity}</span>}
          </span>
        </label>
        <span class="shopping-price">{line === null ? 'No price' : priceText(line)}</span>
      </div>
      {(item.note !== '' || (item.quantity > 1 && item.priceCents !== null)) && (
        <p class="item-detail">{[item.quantity > 1 && item.priceCents !== null ? `${priceText(item.priceCents)} each` : '', item.note].filter((part) => part !== '').join('. ')}</p>
      )}
      <div class="item-actions">
        {item.url !== '' ? (
          <a class="button button-small" href={item.url} target="_blank" rel="noopener noreferrer">
            Open at {siteOf(item.url)}
          </a>
        ) : (
          storeSearches(item.name).map((search) => (
            <a class="button button-small" key={search.store} href={search.address} target="_blank" rel="noopener noreferrer">
              Search {search.store}
            </a>
          ))
        )}
        <button data-hint="Opens this item to change its price, count, link or note" class="button button-small" type="button" aria-expanded={draft !== null} onClick={() => setDraft(draft === null ? draftOf(item) : null)}>
          {draft === null ? 'Edit' : 'Close'}
        </button>
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={item.name} onConfirm={() => void change('DELETE', `/shopping/${item.id}`)} />
      </div>
      {draft !== null && (
        <div class="shopping-edit">
          <Fields id={`shopping-${item.id}`} draft={draft} onChange={setDraft} />
          <button data-hint="Saves the changes to this item" class="button button-small button-solid" type="button" onClick={() => void save()}>
            Save
          </button>
        </div>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </li>
  );
}

export function ShoppingList({ id, project, change }: { id: string; project: Project; change: Change }) {
  const [draft, setDraft] = useState<ShoppingDraft>(BLANK_SHOPPING);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const totals = shoppingTotals(project.shopping);

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    const read = shoppingInput(draft);
    if ('problem' in read) return setStatus(read.problem);
    if (!(await change('POST', '/shopping', read.input))) return setStatus('This was not added. Try again.');
    setDraft(BLANK_SHOPPING);
    setStatus('Added.');
  }

  return (
    <>
      {totals.items > 0 && (
        <div class="shopping-totals">
          <div class="progress-row">
            <progress max={100} value={totals.percent} aria-label={`${totals.bought} of ${totals.items} bought`} />
            <span>{shoppingSummary(totals)}</span>
          </div>
          <p class="shopping-left">
            <span class="shopping-left-figure">{priceText(totals.leftCents)}</span> still to spend
          </p>
        </div>
      )}
      {project.shopping.length === 0 ? (
        <p class="empty">Nothing to buy yet. Add an item, then open a store, find it and paste its link back here.</p>
      ) : (
        <ul class="items">
          {project.shopping.map((item) => (
            <Row key={item.id} item={item} change={change} />
          ))}
        </ul>
      )}
      <button data-hint="Opens a form to add something to buy" class="button button-small" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close the form' : 'Add something to buy'}
      </button>
      {open && (
        <form class="shopping-edit" onSubmit={(event) => void add(event)}>
          <Fields id={id} draft={draft} onChange={setDraft} />
          {storeSearches(draft.name).length > 0 && (
            <p class="shopping-searches">
              {storeSearches(draft.name).map((search) => (
                <a key={search.store} href={search.address} target="_blank" rel="noopener noreferrer">
                  Search {search.store} for it
                </a>
              ))}
            </p>
          )}
          <button data-hint="Adds this to the shopping list" class="button button-small button-solid" type="submit">
            Add to the list
          </button>
        </form>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </>
  );
}
