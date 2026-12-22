import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DeskPlace } from '../../../src/shared/api';
import { changedPlaces, deskExtent, dragged, inColumn, keyed, raised, swapped, type Grip, type Placed } from '../desk';

export interface DeskItem {
  id: number;
  place: DeskPlace;
  label: string;
  kind: string;
  head: ComponentChildren;
  body: ComponentChildren;
}

interface Drag {
  id: number;
  grip: Grip;
  start: DeskPlace;
  fromX: number;
  fromY: number;
}

const PHONE = '(max-width: 699px)';

function usePhone(): boolean {
  const [phone, setPhone] = useState(() => matchMedia(PHONE).matches);
  useEffect(() => {
    const query = matchMedia(PHONE);
    const update = (): void => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

export function DeskSurface({
  items,
  empty,
  onArrange,
  onRemove,
}: {
  items: DeskItem[];
  empty: ComponentChildren;
  onArrange: (moved: Placed[]) => Promise<boolean>;
  onRemove: (id: number) => void;
}) {
  const phone = usePhone();
  const [preview, setPreview] = useState<Placed[] | null>(null);
  const [status, setStatus] = useState('');
  const [moving, setMoving] = useState<number | null>(null);
  const drag = useRef<Drag | null>(null);
  const mat = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 1200, height: 800 });

  useEffect(() => {
    const element = mat.current;
    if (element === null) return;
    const measure = (): void => setView({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [phone]);

  const saved: Placed[] = items.map((item) => ({ id: item.id, ...item.place }));
  const shown = preview ?? saved;
  const placeOf = (id: number): Placed => shown.find((entry) => entry.id === id) ?? saved.find((entry) => entry.id === id)!;

  async function commit(next: Placed[]): Promise<void> {
    const moved = changedPlaces(saved, next);
    if (moved.length === 0) {
      setPreview(null);
      return;
    }
    setPreview(next);
    const ok = await onArrange(moved);
    setPreview(null);
    setStatus(ok ? '' : 'The desk was not saved. Try again.');
  }

  function withPiece(next: Placed): Placed[] {
    return shown.map((entry) => (entry.id === next.id ? next : entry));
  }

  function begin(event: PointerEvent, id: number, grip: Grip): void {
    if (event.button !== 0 || phone) return;
    if (grip === 'move' && (event.target as HTMLElement).closest('input, textarea, button, a, select, details, summary') !== null) return;
    const lifted = raised(shown, id);
    if (lifted !== null) setPreview(withPiece(lifted));
    const start = lifted ?? placeOf(id);
    drag.current = { id, grip, start, fromX: event.clientX, fromY: event.clientY };
    setMoving(id);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function during(event: PointerEvent): void {
    const active = drag.current;
    if (active === null) return;
    const next = { id: active.id, ...dragged(active.start, event.clientX - active.fromX, event.clientY - active.fromY, active.grip) };
    setPreview((current) => (current ?? saved).map((entry) => (entry.id === next.id ? next : entry)));
  }

  function finish(): void {
    if (drag.current === null) return;
    drag.current = null;
    setMoving(null);
    void commit(preview ?? saved);
  }

  function key(event: KeyboardEvent, id: number): void {
    const next = keyed(placeOf(id), event.key, event.shiftKey, event.altKey);
    if (next === null) return;
    event.preventDefault();
    void commit(withPiece({ id, ...next }));
  }

  function front(id: number): void {
    const lifted = raised(shown, id);
    if (lifted !== null) void commit(withPiece(lifted));
  }

  function step(id: number, direction: -1 | 1): void {
    const moved = swapped(shown, id, direction);
    if (moved.length > 0) void commit(shown.map((entry) => moved.find((change) => change.id === entry.id) ?? entry));
  }

  const extent = deskExtent(shown, view.width, view.height);
  const ordered = phone ? inColumn(items.map((item) => ({ ...item, ...placeOf(item.id) }))) : [...items].sort((a, b) => a.id - b.id);

  return (
    <div class={`desk-mat${phone ? ' is-column' : ''}`} ref={mat}>
      <p class="form-status desk-status" role="status">
        {status}
      </p>
      {items.length === 0 && <div class="desk-empty">{empty}</div>}
      <div class="desk-surface" style={phone ? undefined : { width: `${extent.width}px`, height: `${extent.height}px` }}>
        {ordered.map((item, at) => {
          const place = placeOf(item.id);
          return (
            <section
              key={item.id}
              class={`desk-piece${moving === item.id ? ' is-moving' : ''}`}
              data-kind={item.kind}
              aria-label={item.label}
              style={phone ? undefined : { left: `${place.x}px`, top: `${place.y}px`, width: `${place.w}px`, height: `${place.h}px`, zIndex: place.z }}
              onPointerDown={(event) => {
                if (!phone && (event.target as HTMLElement).closest('.desk-piece-head, .desk-size') === null) front(item.id);
              }}
            >
              <header class="desk-piece-head" onPointerDown={(event) => begin(event, item.id, 'move')} onPointerMove={during} onPointerUp={finish} onPointerCancel={finish}>
                {!phone && (
                  <span
                    class="desk-grip"
                    role="button"
                    tabIndex={0}
                    aria-label={`Move ${item.label}. Arrow keys move it, Shift moves it farther, Alt with the arrow keys sizes it`}
                    onKeyDown={(event) => key(event, item.id)}
                  />
                )}
                <div class="desk-piece-title">{item.head}</div>
                {phone && (
                  <>
                    <button data-hint="Moves this piece up the desk" class="button button-small" type="button" disabled={at === 0} aria-label={`Move up: ${item.label}`} onClick={() => step(item.id, -1)}>
                      Up
                    </button>
                    <button data-hint="Moves this piece down the desk" class="button button-small" type="button" disabled={at === ordered.length - 1} aria-label={`Move down: ${item.label}`} onClick={() => step(item.id, 1)}>
                      Down
                    </button>
                  </>
                )}
                <button data-hint="Takes this off the desk. What it shows stays where it is kept" class="desk-off" type="button" aria-label={`Take off the desk: ${item.label}`} onClick={() => onRemove(item.id)}>
                  <span aria-hidden="true" />
                </button>
              </header>
              <div class="desk-piece-body">{item.body}</div>
              {!phone && <span class="desk-size" aria-hidden="true" onPointerDown={(event) => begin(event, item.id, 'size')} onPointerMove={during} onPointerUp={finish} onPointerCancel={finish} />}
            </section>
          );
        })}
      </div>
    </div>
  );
}
