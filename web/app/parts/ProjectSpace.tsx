import { useState } from 'preact/hooks';
import { LIMITS, type Project } from '../../../src/shared/api';
import { MIDDLE } from '../../../src/shared/project-space';
import type { Change } from '../pages/ProjectPage';
import { usePhone } from '../phone';
import { middlePicture, notPlaced, pictureOfThing, ringArc, ringPlace, spaceHeight, spotLook, spotPlaces, type LooseThing } from '../space';
import { ConfirmButton } from './ConfirmButton';
import { SpotIcon } from './SpotIcon';
import { SpotWindow } from './SpotWindow';

const LOOSE_SHOWN = 6;
const RING = 96;

export function ProjectSpace({ project, change }: { project: Project; change: Change }) {
  const phone = usePhone();
  const [open, setOpen] = useState<number | null>(null);
  const [held, setHeld] = useState<LooseThing | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const spots = project.spots;
  const looks = spots.map((spot) => spotLook(project, spot));
  const places = spotPlaces(spots.length);
  const loose = notPlaced(project);
  const middle = middlePicture(project);
  const picture = middle === null ? null : pictureOfThing(middle);

  async function place(item: LooseThing, spot: number): Promise<void> {
    setHeld(null);
    setOver(null);
    if (spot === MIDDLE && item.picture === null) return setStatus('Only a picture goes in the middle.');
    const worked =
      item.thing === null
        ? await change('POST', '/things', { kind: 'material', refKey: item.itemKey, title: item.title, detail: item.detail, spot })
        : await change('PATCH', `/things/${item.thing.id}`, { spot });
    setStatus(worked ? '' : 'This was not placed. Try again.');
  }

  function press(spot: number): void {
    if (held !== null) void place(held, spot);
    else setOpen(spot);
  }

  const drop = (spot: number) => ({
    onDragOver: (event: DragEvent) => {
      if (held === null) return;
      event.preventDefault();
      setOver(spot);
    },
    onDragLeave: () => setOver(null),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (held !== null) void place(held, spot);
    },
  });

  async function addSpot(event: Event): Promise<void> {
    event.preventDefault();
    if (name.trim() === '') return;
    if (!(await change('POST', '/spots', { name }))) return setStatus('This spot was not added. Try again.');
    setName('');
    setNaming(false);
    setStatus('');
  }

  return (
    <section class="space" aria-label="The project">
      <div class={`space-field${held === null ? '' : ' is-placing'}`} style={phone ? undefined : { height: `${spaceHeight(spots.length)}px` }}>
        {!phone && (
          <svg class="space-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {places.map((at, index) => (
              <line key={spots[index]!.spot} x1="50" y1="50" x2={at.x} y2={at.y} class={looks[index]!.filled ? 'is-filled' : undefined} />
            ))}
          </svg>
        )}
        <button class={`space-middle${over === MIDDLE ? ' is-over' : ''}`} type="button" data-hint={picture === null ? 'Puts a picture in the middle of the project' : 'Changes the picture'} onClick={() => press(MIDDLE)} {...drop(MIDDLE)}>
          <svg class="space-ring" viewBox="0 0 200 200" aria-hidden="true">
            {spots.map((spot, index) => (
              <path key={spot.spot} d={ringArc(ringPlace(index, spots.length), spots.length, RING)} class={looks[index]!.filled ? 'is-filled' : undefined} />
            ))}
          </svg>
          <span class="space-disc">{picture === null ? <span class="space-disc-empty">+ A picture</span> : <img src={picture} alt={middle!.title} />}</span>
        </button>
        {spots.map((spot, index) => {
          const look = looks[index]!;
          return (
            <button
              key={spot.spot}
              type="button"
              class={`space-spot${look.filled ? ' is-filled' : ''}${look.cover === null ? '' : ' has-cover'}${over === spot.spot ? ' is-over' : ''}`}
              style={phone ? undefined : { left: `${places[index]!.x}%`, top: `${places[index]!.y}%` }}
              data-hint={held !== null ? 'Puts what you chose here' : look.filled ? 'Opens this spot' : 'Opens what can go here'}
              aria-label={`${spot.name}: ${look.filled ? [...look.faces.map((face) => face.label), ...look.words].join(', ') || 'a picture' : 'nothing yet'}`}
              onClick={() => press(spot.spot)}
              {...drop(spot.spot)}
            >
              {look.cover !== null && <img class="space-cover" src={look.cover} alt="" />}
              <span class="space-spot-name">
                <SpotIcon kind={spot.kind} />
                {spot.name}
              </span>
              {look.faces.length > 0 && (
                <span class="space-faces">
                  {look.faces.map((face) => (
                    <span key={face.key} class="space-face">
                      {face.initials}
                    </span>
                  ))}
                </span>
              )}
              {look.words.map((words) => (
                <span key={words} class="space-words">
                  {words}
                </span>
              ))}
              {look.more > 0 && <span class="space-more">and {look.more} more</span>}
              {!look.filled && <span class="space-plus">+</span>}
            </button>
          );
        })}
      </div>
      <p class="form-status" role="status">
        {held === null ? status : `Choose a spot for: ${held.title}`}
      </p>
      {held !== null && (
        <div class="item-actions space-held">
          <button data-hint="Leaves it where it is" class="button button-small" type="button" onClick={() => setHeld(null)}>
            Never mind
          </button>
          <ConfirmButton
            label="Take it out of the project"
            confirmLabel="Confirm. It leaves this project"
            describes={held.title}
            onConfirm={() => {
              setHeld(null);
              void change('DELETE', held.removes).then((gone) => setStatus(gone ? '' : 'This was not removed. Try again.'));
            }}
          />
        </div>
      )}
      <div class="space-edge">
        {loose.length > 0 && (
          <>
            <h2>Not placed yet</h2>
            <ul class="space-loose">
              {loose.slice(0, all ? undefined : LOOSE_SHOWN).map((item) => (
                <li key={item.key}>
                  <button
                    type="button"
                    class="loose-thing"
                    draggable
                    aria-pressed={held?.key === item.key}
                    data-hint="Drag this onto a spot, or press it and then press a spot"
                    onDragStart={(event) => {
                      event.dataTransfer?.setData('text/plain', item.title);
                      setTimeout(() => setHeld(item), 0);
                    }}
                    onDragEnd={() => {
                      setHeld(null);
                      setOver(null);
                    }}
                    onClick={() => setHeld(held?.key === item.key ? null : item)}
                  >
                    {item.picture !== null && <img src={item.picture} alt="" />}
                    <span>{item.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!all && loose.length > LOOSE_SHOWN && (
              <button class="save-more" type="button" data-hint="Shows the rest" onClick={() => setAll(true)}>
                {loose.length - LOOSE_SHOWN} more
              </button>
            )}
          </>
        )}
        {naming ? (
          <form class="spot-write" onSubmit={(event) => void addSpot(event)}>
            <label class="visually-hidden" for="new-spot">
              Name of the new spot
            </label>
            <input id="new-spot" type="text" maxLength={LIMITS.shapeLabel} placeholder="What goes there" value={name} ref={(field) => field?.focus()} onInput={(event) => setName(event.currentTarget.value)} />
            <button data-hint="Adds this spot around the project" class="button" type="submit">
              Add
            </button>
          </form>
        ) : (
          spots.length < LIMITS.spotsPerProject && (
            <button class="save-more" type="button" data-hint="Adds a spot of your own around the project" onClick={() => setNaming(true)}>
              Add a spot
            </button>
          )
        )}
      </div>
      <SpotWindow project={project} spot={spots.find((spot) => spot.spot === open) ?? null} open={open !== null} change={change} onClose={() => setOpen(null)} />
    </section>
  );
}
