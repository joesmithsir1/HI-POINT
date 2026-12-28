import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, PICTURE_PATH, PICTURE_REF, type PinInput, type Project, type ProjectSpot, type ProjectThing } from '../../../src/shared/api';
import { MIDDLE, thingsOn } from '../../../src/shared/project-space';
import { useAreaEvents } from '../area-events-store';
import { useContacts } from '../contacts-store';
import { partnerInput } from '../contacts';
import { longDate } from '../dates';
import { pinInput as promotionPin } from '../house-promotions';
import { useHousePromotions } from '../house-promotions-store';
import { contactText, grouped, KIND_TITLES } from '../organizations';
import { useOrganizations } from '../organizations-store';
import { pictureTitle, priceText } from '../outside';
import type { Change } from '../pages/ProjectPage';
import { shrinkPicture } from '../picture-shrink';
import { keepPicture, usePictures } from '../pictures-store';
import { BLANK_COST, budgetInput, costInput } from '../planning';
import { usePlans } from '../plans-store';
import { MAIN_WINDOW } from '../window-names';
import { useWorkspace } from '../workspace-store';
import { ConfirmButton } from './ConfirmButton';
import { SpotIcon } from './SpotIcon';

const FAILED = 'This was not added. Try again.';
const PICTURES_SHOWN = 7;
const SHOWN_FIRST = 4;

interface PartProps {
  project: Project;
  spot: number;
  change: Change;
  onStatus: (status: string) => void;
}

const said = (onStatus: (status: string) => void) => (worked: boolean): boolean => {
  onStatus(worked ? '' : FAILED);
  return worked;
};

async function placeMaterial(change: Change, spot: number, item: PinInput): Promise<boolean> {
  return (await change('POST', '/materials', item)) && change('POST', '/things', { kind: 'material', refKey: item.itemKey, title: item.title, detail: item.detail, spot });
}

function Group({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="spot-group">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

interface Chip {
  key: string;
  label: string;
  note?: string;
  onPress: () => void;
}

function Chips({ chips, hint }: { chips: Chip[]; hint: string }) {
  const [all, setAll] = useState(false);
  return (
    <div class="spot-chips">
      {chips.slice(0, all ? undefined : SHOWN_FIRST).map((chip) => (
        <button key={chip.key} class="spot-chip" type="button" data-hint={hint} onClick={chip.onPress}>
          {chip.label}
          {chip.note !== undefined && <span class="spot-chip-note">{chip.note}</span>}
        </button>
      ))}
      {!all && chips.length > SHOWN_FIRST && (
        <button class="spot-chip is-quiet" type="button" data-hint="Shows the rest of the choices" onClick={() => setAll(true)}>
          More choices
        </button>
      )}
    </div>
  );
}

function Write({ id, label, detailLabel, spot, change, onStatus }: PartProps & { id: string; label: string; detailLabel?: string }) {
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return;
    if (!said(onStatus)(await change('POST', '/things', { kind: 'words', title, detail, spot }))) return;
    setTitle('');
    setDetail('');
  }

  return (
    <form class="spot-write" onSubmit={(event) => void add(event)}>
      <label class="visually-hidden" for={id}>
        {label}
      </label>
      <input id={id} type="text" maxLength={LIMITS.title} placeholder={label} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      {detailLabel !== undefined && (
        <>
          <label class="visually-hidden" for={`${id}-detail`}>
            {detailLabel}
          </label>
          <input id={`${id}-detail`} type="text" maxLength={LIMITS.detail} placeholder={detailLabel} value={detail} onInput={(event) => setDetail(event.currentTarget.value)} />
        </>
      )}
      <button data-hint="Puts what you typed on this spot" class="button button-solid" type="submit">
        Add
      </button>
    </form>
  );
}

function PeopleToAdd({ project, change, onStatus }: PartProps) {
  const { contacts } = useContacts();
  const { organizations } = useOrganizations();
  const [name, setName] = useState('');
  const here = new Set(project.partners.map((partner) => partner.name));
  const free = (contacts ?? []).filter((contact) => !here.has(contact.name));
  const add = async (partner: object): Promise<boolean> => said(onStatus)(await change('POST', '/partners', partner));

  return (
    <>
      {free.length > 0 && (
        <Group title="Your contacts">
          <Chips hint="Adds this person to the project" chips={free.map((contact) => ({ key: String(contact.id), label: contact.name, note: contact.organization === '' ? undefined : contact.organization, onPress: () => void add(partnerInput(contact)) }))} />
        </Group>
      )}
      <Group title="Someone from Allies">
        <select
          class="plan-add"
          aria-label="Someone from Allies"
          value=""
          onChange={(event) => {
            const ally = (organizations ?? []).find((entry) => String(entry.id) === event.currentTarget.value);
            event.currentTarget.value = '';
            if (ally !== undefined) void add({ name: ally.name.slice(0, LIMITS.partnerField), organization: '', role: KIND_TITLES[ally.kind], contact: contactText(ally).slice(0, LIMITS.partnerField) });
          }}
        >
          <option value="">Choose</option>
          {grouped((organizations ?? []).filter((entry) => !here.has(entry.name))).map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.organizations.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Group>
      <Group title="Someone new">
        <form
          class="spot-write"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() !== '') void add({ name }).then((worked) => worked && setName(''));
          }}
        >
          <label class="visually-hidden" for="spot-person">
            Name
          </label>
          <input id="spot-person" type="text" maxLength={LIMITS.partnerField} placeholder="Name" value={name} onInput={(event) => setName(event.currentTarget.value)} />
          <button data-hint="Adds this person to the project" class="button button-solid" type="submit">
            Add
          </button>
        </form>
      </Group>
    </>
  );
}

function PlacesToAdd(props: PartProps) {
  const { spot, change, onStatus } = props;
  const { events } = useAreaEvents();
  const place = async (title: string, detail: string): Promise<boolean> => said(onStatus)(await change('POST', '/things', { kind: 'words', title: title.slice(0, LIMITS.title), detail: detail.slice(0, LIMITS.detail), spot }));
  return (
    <>
      <Group title="A place">
        <div class="spot-chips">
          <button class="spot-chip" type="button" data-hint="Puts the store on this spot" onClick={() => void place('Our store', '1015 McCausland Ave')}>
            Our store
          </button>
        </div>
        <Write {...props} id="spot-place" label="Another place" />
      </Group>
      {(events ?? []).length > 0 && (
        <Group title="An event in St. Louis">
          <select
            class="plan-add"
            aria-label="An event in St. Louis"
            value=""
            onChange={(event) => {
              const chosen = events!.find((entry) => String(entry.id) === event.currentTarget.value);
              event.currentTarget.value = '';
              if (chosen !== undefined) void place(chosen.name, [chosen.startsOn === '' ? '' : longDate(chosen.startsOn), chosen.place].filter((part) => part !== '').join(', '));
            }}
          >
            <option value="">Choose</option>
            {events!.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </Group>
      )}
    </>
  );
}

function ThingsWeDo(props: PartProps) {
  const { project, spot, change, onStatus } = props;
  const { plans } = usePlans();
  const here = new Set([...thingsOn(project, spot).map((thing) => thing.title), ...project.ideaList.map((idea) => idea.text)]);
  const open = project.ideaList.filter((idea) => idea.status === 'open');
  const ideas = (plans?.ideas ?? []).filter((idea) => !here.has(idea.title));
  return (
    <>
      <Group title="Something we do">
        <Write {...props} id="spot-do" label="A few words is enough" />
      </Group>
      {open.length > 0 && (
        <Group title="From this project’s ideas">
          <Chips hint="Keeps this idea as part of what you do" chips={open.map((idea) => ({ key: String(idea.id), label: idea.text, onPress: () => void change('PATCH', `/ideas/${idea.id}`, { status: 'kept' }).then(said(onStatus)) }))} />
        </Group>
      )}
      {ideas.length > 0 && (
        <Group title="One of your saved ideas">
          <select
            class="plan-add"
            aria-label="One of your saved ideas"
            value=""
            onChange={(event) => {
              const chosen = ideas.find((idea) => String(idea.id) === event.currentTarget.value);
              event.currentTarget.value = '';
              if (chosen !== undefined) void change('POST', '/things', { kind: 'words', title: chosen.title.slice(0, LIMITS.title), detail: chosen.note.slice(0, LIMITS.detail), spot }).then(said(onStatus));
            }}
          >
            <option value="">Choose</option>
            {ideas.map((idea) => (
              <option key={idea.id} value={idea.id}>
                {idea.title}
              </option>
            ))}
          </select>
        </Group>
      )}
    </>
  );
}

function PromotionsToAdd(props: PartProps) {
  const { project, spot, change, onStatus } = props;
  const { report } = useHousePromotions();
  const here = new Set(thingsOn(project, spot).map((thing) => thing.refKey));
  const running = (report?.promotions ?? []).map((promotion) => ({ promotion, pin: promotionPin(promotion) })).filter(({ pin }) => !here.has(pin.itemKey));
  return (
    <>
      <Group title="Make one for this project">
        <Write {...props} id="spot-promotion" label="What people get" detailLabel="Who it is for, and when" />
        <p class="basis">It stays in this project. It does not change the promotions Hi-Pointe runs.</p>
        <a class="button button-small" href="/missouri-regulations/promotions-discounts-and-free-product" target={MAIN_WINDOW} data-hint="Opens what Missouri allows">
          What Missouri allows
        </a>
      </Group>
      {running.length > 0 && (
        <Group title="Use one Hi-Pointe already runs">
          <Chips hint="Puts this promotion on this spot" chips={running.map(({ promotion, pin }) => ({ key: String(promotion.id), label: promotion.name, note: promotion.gives, onPress: () => void placeMaterial(change, spot, pin).then(said(onStatus)) }))} />
        </Group>
      )}
    </>
  );
}

function WordsGetOut(props: PartProps) {
  const { project, spot, change, onStatus } = props;
  const { organizations } = useOrganizations();
  const here = new Set(thingsOn(project, spot).map((thing) => thing.title));
  const papers = (organizations ?? []).filter((entry) => entry.kind === 'publication' && !here.has(entry.name));
  return (
    <>
      <Group title="How people find out">
        <Write {...props} id="spot-hear" label="A few words is enough" />
      </Group>
      {papers.length > 0 && (
        <Group title="A local publication">
          <Chips
            hint="Puts this publication on this spot, with its contact"
            chips={papers.map((paper) => ({
              key: String(paper.id),
              label: paper.name,
              onPress: () => void change('POST', '/things', { kind: 'words', title: paper.name.slice(0, LIMITS.title), detail: contactText(paper).slice(0, LIMITS.detail), spot }).then(said(onStatus)),
            }))}
          />
        </Group>
      )}
    </>
  );
}

function CostsToAdd({ project, change, onStatus }: PartProps) {
  const [draft, setDraft] = useState(BLANK_COST);
  const [budget, setBudget] = useState(project.budgetCents === null ? '' : (project.budgetCents / 100).toFixed(2));

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    const read = costInput(draft);
    if ('problem' in read) return onStatus(read.problem);
    if (said(onStatus)(await change('POST', '/costs', read.input))) setDraft(BLANK_COST);
  }

  async function keep(event: Event): Promise<void> {
    event.preventDefault();
    const read = budgetInput(budget);
    if ('problem' in read) return onStatus(read.problem);
    onStatus((await change('PATCH', '', read)) ? 'Saved.' : 'This was not saved. Try again.');
  }

  return (
    <>
      <Group title="Add a cost">
        <form class="spot-write" onSubmit={(event) => void add(event)}>
          <label class="visually-hidden" for="spot-cost-name">
            What it is for
          </label>
          <input id="spot-cost-name" type="text" maxLength={LIMITS.partnerField} placeholder="What it is for" value={draft.name} onInput={(event) => setDraft({ ...draft, name: event.currentTarget.value })} />
          <label class="visually-hidden" for="spot-cost-amount">
            Dollars
          </label>
          <input id="spot-cost-amount" class="is-short" type="text" inputMode="decimal" placeholder="Dollars" value={draft.amount} onInput={(event) => setDraft({ ...draft, amount: event.currentTarget.value })} />
          <button data-hint="Adds this cost" class="button button-solid" type="submit">
            Add
          </button>
        </form>
      </Group>
      <Group title="What we can spend">
        <form class="spot-write" onSubmit={(event) => void keep(event)}>
          <label class="visually-hidden" for="spot-budget">
            Dollars we can spend
          </label>
          <input id="spot-budget" class="is-short" type="text" inputMode="decimal" placeholder="Dollars" value={budget} onInput={(event) => setBudget(event.currentTarget.value)} />
          <button data-hint="Saves the budget for this project" class="button" type="submit">
            Save
          </button>
        </form>
      </Group>
    </>
  );
}

function PicturesToAdd({ project, spot, change, onStatus }: PartProps) {
  const { pictures } = usePictures();
  const [all, setAll] = useState(false);
  const here = new Set(thingsOn(project, spot).map((thing) => thing.refKey));
  const free = (pictures ?? []).filter((picture) => !here.has(PICTURE_REF(picture.id)));
  const place = async (id: number, title: string): Promise<boolean> => said(onStatus)(await change('POST', '/things', { kind: 'picture', refKey: PICTURE_REF(id), title: title.slice(0, LIMITS.title), spot }));

  async function add(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file === undefined) return;
    onStatus('Adding the picture.');
    const small = await shrinkPicture(file);
    if (small === null) return onStatus('That file could not be read as a picture. Save it as a JPEG or PNG first.');
    const kept = await keepPicture({ title: pictureTitle(file.name), width: small.width, height: small.height, data: small.data });
    if (kept === 'full') return onStatus(`You have ${LIMITS.picturesPerAccount} pictures, the most that can be kept. Remove one first.`);
    if (kept === null) return onStatus(FAILED);
    await place(kept.id, kept.title);
  }

  return (
    <Group title="A picture">
      <div class="spot-pictures">
        <label class="spot-picture-add" data-hint="Chooses a picture from this device">
          <span aria-hidden="true">+</span>
          From this device
          <input class="visually-hidden" type="file" accept="image/*" onChange={(event) => void add(event.currentTarget)} />
        </label>
        {free.slice(0, all ? undefined : PICTURES_SHOWN).map((picture) => (
          <button key={picture.id} class="spot-picture" type="button" data-hint="Puts this picture here" aria-label={picture.title} onClick={() => void place(picture.id, picture.title)}>
            <img src={PICTURE_PATH(picture.id)} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {!all && free.length > PICTURES_SHOWN && (
        <button class="save-more" type="button" data-hint="Shows the rest of your pictures" onClick={() => setAll(true)}>
          More pictures
        </button>
      )}
    </Group>
  );
}

function SavedToAdd({ project, spot, change, onStatus }: PartProps) {
  const { pins } = useWorkspace();
  const here = new Set(thingsOn(project, spot).map((thing) => thing.refKey));
  const free = pins.filter((pin) => !here.has(pin.itemKey));
  if (free.length === 0) return null;
  return (
    <Group title="From your Saved shelf">
      <select
        class="plan-add"
        aria-label="From your Saved shelf"
        value=""
        onChange={(event) => {
          const pin = free.find((entry) => String(entry.id) === event.currentTarget.value);
          event.currentTarget.value = '';
          if (pin !== undefined) void placeMaterial(change, spot, { itemKey: pin.itemKey, title: pin.title, detail: pin.detail, path: pin.path }).then(said(onStatus));
        }}
      >
        <option value="">Choose</option>
        {free.map((pin) => (
          <option key={pin.id} value={pin.id}>
            {pin.title}
          </option>
        ))}
      </select>
    </Group>
  );
}

function Here({ project, spot, change }: { project: Project; spot: ProjectSpot | null; change: Change }) {
  const [all, setAll] = useState(false);
  const things = thingsOn(project, spot?.spot ?? MIDDLE);
  const linkOf = (thing: ProjectThing): string => (thing.kind === 'material' ? (project.materialList.find((material) => material.itemKey === thing.refKey)?.path ?? '') : '');
  const partners = spot?.kind === 'who' ? project.partners : [];
  const ideas = spot?.kind === 'do' ? project.ideaList.filter((idea) => idea.status === 'kept') : [];
  const costs = spot?.kind === 'cost' ? project.costs : [];
  const total = things.length + partners.length + ideas.length + costs.length;
  if (total === 0) return null;
  return (
    <>
    <ul class={`spot-here${all ? ' is-all' : ''}`}>
      {partners.map((partner) => (
        <li key={`partner:${partner.id}`}>
          <div>
            <p class="spot-here-title">{partner.name}</p>
            <p class="spot-here-detail">{[partner.organization, partner.role, partner.contact].filter((part) => part !== '').join(', ')}</p>
          </div>
          <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={partner.name} onConfirm={() => void change('DELETE', `/partners/${partner.id}`)} />
        </li>
      ))}
      {ideas.map((idea) => (
        <li key={`idea:${idea.id}`}>
          <p class="spot-here-title">{idea.text}</p>
          <button data-hint="Puts this back with the project’s open ideas" class="button button-small" type="button" onClick={() => void change('PATCH', `/ideas/${idea.id}`, { status: 'open' })}>
            Take off
          </button>
        </li>
      ))}
      {costs.map((cost) => (
        <li key={`cost:${cost.id}`}>
          <p class="spot-here-title">
            {cost.name}, {priceText(cost.amountCents)}
          </p>
          <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={cost.name} onConfirm={() => void change('DELETE', `/costs/${cost.id}`)} />
        </li>
      ))}
      {things.map((thing) => {
        const link = linkOf(thing);
        return (
          <li key={thing.id} class={thing.kind === 'picture' ? 'is-picture' : undefined}>
            {thing.kind === 'picture' && <img src={PICTURE_PATH(Number(thing.refKey.split(':')[1]))} alt={thing.title} loading="lazy" />}
            <div>
              <p class="spot-here-title">{link === '' ? thing.title : <a href={link} target={link.startsWith('/') ? MAIN_WINDOW : '_blank'} rel="noreferrer">{thing.title}</a>}</p>
              {thing.detail !== '' && <p class="spot-here-detail">{thing.detail}</p>}
            </div>
            <div class="item-actions">
              {thing.kind === 'picture' && spot !== null && (
                <button data-hint="Puts this picture in the middle of the project" class="button button-small" type="button" onClick={() => void change('PATCH', `/things/${thing.id}`, { spot: MIDDLE })}>
                  Put in the middle
                </button>
              )}
              <button data-hint="Takes this off the spot and leaves it in the project" class="button button-small" type="button" onClick={() => void change('PATCH', `/things/${thing.id}`, { spot: null })}>
                Take off
              </button>
              {thing.kind === 'words' && <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={thing.title} onConfirm={() => void change('DELETE', `/things/${thing.id}`)} />}
            </div>
          </li>
        );
      })}
    </ul>
    {!all && total > SHOWN_FIRST && (
      <button class="save-more" type="button" data-hint="Shows everything on this spot" onClick={() => setAll(true)}>
        {total - SHOWN_FIRST} more here
      </button>
    )}
    </>
  );
}

function SpotSettings({ spot, change, onRemoved }: { spot: ProjectSpot; change: Change; onRemoved: () => void }) {
  const [name, setName] = useState(spot.name);
  return (
    <details class="company-more spot-settings">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        Rename or remove this spot
      </summary>
      <div class="spot-write">
        <label class="visually-hidden" for="spot-name">
          Name of this spot
        </label>
        <input id="spot-name" type="text" maxLength={LIMITS.shapeLabel} value={name} onInput={(event) => setName(event.currentTarget.value)} />
        <button data-hint="Saves the new name" class="button" type="button" disabled={name.trim() === '' || name === spot.name} onClick={() => void change('PATCH', `/spots/${spot.spot}`, { name })}>
          Rename
        </button>
        <ConfirmButton label="Remove spot" confirmLabel="Confirm remove. What is on it stays in the project" describes={spot.name} onConfirm={() => void change('DELETE', `/spots/${spot.spot}`).then((gone) => gone && onRemoved())} />
      </div>
    </details>
  );
}

export function SpotWindow({ project, spot, open, change, onClose }: { project: Project; spot: ProjectSpot | null; open: boolean; change: Change; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) {
      setStatus('');
      element.showModal();
    }
    if (!open && element.open) element.close();
  }, [open]);

  const props: PartProps = { project, spot: spot?.spot ?? MIDDLE, change, onStatus: setStatus };
  return (
    <dialog class="sheet spot-window" ref={dialog} aria-labelledby="spot-window-title" onClose={onClose}>
      {open && (
        <div class="sheet-body">
          <header class="spot-window-head">
            {spot !== null && <SpotIcon kind={spot.kind} />}
            <h2 id="spot-window-title">{spot?.name ?? 'The picture in the middle'}</h2>
            <button data-hint="Goes back to the project" class="button button-solid" type="button" onClick={onClose}>
              Done
            </button>
          </header>
          <Here project={project} spot={spot} change={change} />
          <p class="form-status" role="status">
            {status}
          </p>
          {spot?.kind === 'who' && <PeopleToAdd {...props} />}
          {spot?.kind === 'where' && <PlacesToAdd {...props} />}
          {spot?.kind === 'do' && <ThingsWeDo {...props} />}
          {spot?.kind === 'promotion' && <PromotionsToAdd {...props} />}
          {spot?.kind === 'hear' && <WordsGetOut {...props} />}
          {spot?.kind === 'cost' && <CostsToAdd {...props} />}
          {spot?.kind === 'other' && (
            <Group title="Write it">
              <Write {...props} id="spot-other" label="A few words is enough" />
            </Group>
          )}
          {spot?.kind !== 'cost' && <PicturesToAdd {...props} />}
          {spot !== null && spot.kind !== 'cost' && <SavedToAdd {...props} />}
          {spot !== null && <SpotSettings key={spot.name} spot={spot} change={change} onRemoved={onClose} />}
        </div>
      )}
    </dialog>
  );
}
