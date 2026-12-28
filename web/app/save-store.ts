import { useEffect, useState } from 'preact/hooks';
import { LIMITS, PICTURE_REF, type PinInput, type Project } from '../../src/shared/api';
import { api } from './api';
import { keepCurrentProject } from './current-project';
import { pictureOf } from './grab-picture';
import { shrinkPicture } from './picture-shrink';
import { keepPicture, removePicture } from './pictures-store';
import { announceProjects } from './projects-store';
import { findPin, removePin, savePin, workspaceNow } from './workspace-store';

export interface SaveAsk {
  title: string;
  item: PinInput | null;
  drawing: Element | null;
  pictureId?: number;
  shelved?: boolean;
}

export type SaveAs = 'words' | 'picture';
export type SaveTo = { kind: 'project'; id: number; title: string } | { kind: 'any' } | { kind: 'new' };

export interface SaveDone {
  text: string;
  undo: (() => Promise<boolean>) | null;
}

export interface Brought {
  title: string;
  item: PinInput | null;
  pictureId: number | null;
}

export const BROUGHT_KEY = 'hp-brought';

let asked: SaveAsk | null = null;
let done: SaveDone | null = null;
const saved = new Set<string>();
const listeners = new Set<() => void>();
const tell = (): void => listeners.forEach((listener) => listener());

export function askWhere(ask: SaveAsk | null): void {
  asked = ask;
  if (ask !== null) done = null;
  tell();
}

export function clearDone(): void {
  done = null;
  tell();
}

export function useSaving(): { asked: SaveAsk | null; done: SaveDone | null; savedKeys: ReadonlySet<string> } {
  const [state, setState] = useState({ asked, done, savedKeys: saved as ReadonlySet<string> });
  useEffect(() => {
    const update = (): void => setState({ asked, done, savedKeys: saved });
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}

export function keepBrought(brought: Brought | null): void {
  try {
    if (brought === null) localStorage.removeItem(BROUGHT_KEY);
    else localStorage.setItem(BROUGHT_KEY, JSON.stringify(brought));
  } catch {
    return;
  }
}

export function readBrought(): Brought | null {
  try {
    const held = localStorage.getItem(BROUGHT_KEY);
    return held === null ? null : (JSON.parse(held) as Brought);
  } catch {
    return null;
  }
}

async function send(projectId: number, method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<Project | null> {
  const result = await api<Project>(method, `/api/projects/${projectId}${path}`, body);
  if (!result.ok || result.data === null) return null;
  announceProjects(result.data);
  return result.data;
}

export const wordsToProject = (projectId: number, item: PinInput): Promise<Project | null> => send(projectId, 'POST', '/materials', item);
export const pictureToProject = (projectId: number, pictureId: number, title: string): Promise<Project | null> =>
  send(projectId, 'POST', '/things', { kind: 'picture', refKey: PICTURE_REF(pictureId), title: title.slice(0, LIMITS.title), spot: null });

async function drawn(ask: SaveAsk): Promise<number | string> {
  if (ask.pictureId !== undefined) return ask.pictureId;
  if (ask.drawing === null) return 'There is no picture to save there.';
  const blob = await pictureOf(ask.drawing);
  const small = blob === null ? null : await shrinkPicture(blob);
  const picture = small === null ? null : await keepPicture({ title: ask.title.slice(0, LIMITS.title), width: small.width, height: small.height, data: small.data });
  if (picture === 'full') return `You have ${LIMITS.picturesPerAccount} pictures, the most that can be kept. Remove one first.`;
  return picture === null ? 'The picture was not saved. Try again.' : picture.id;
}

const FAILED = 'This was not saved. Try again.';

export async function saveIt(ask: SaveAsk, as: SaveAs, to: SaveTo, materialsBefore: number): Promise<string | null> {
  let pictureId: number | null = null;
  if (as === 'picture') {
    const made = await drawn(ask);
    if (typeof made === 'string') return made;
    pictureId = made;
  } else if (ask.item === null) return 'There are no words to save there.';
  if (to.kind === 'new') {
    keepBrought({ title: ask.title, item: pictureId === null ? ask.item : null, pictureId });
    asked = null;
    tell();
    return null;
  }
  if (to.kind === 'project') {
    if (pictureId !== null) {
      const id = pictureId;
      const project = await pictureToProject(to.id, id, ask.title);
      if (project === null) {
        if (ask.pictureId === undefined) await removePicture(id);
        return FAILED;
      }
      const thing = project.things.find((entry) => entry.refKey === PICTURE_REF(id));
      done = {
        text: `Saved to ${to.title}`,
        undo: ask.pictureId === undefined ? () => removePicture(id) : thing === undefined ? null : async () => (await send(to.id, 'DELETE', `/things/${thing.id}`)) !== null,
      };
    } else {
      const item = ask.item!;
      const project = await wordsToProject(to.id, item);
      if (project === null) return FAILED;
      const material = project.materialList.find((entry) => entry.itemKey === item.itemKey);
      const fresh = project.materialList.length > materialsBefore;
      done = {
        text: fresh ? `Saved to ${to.title}` : `Already in ${to.title}`,
        undo: fresh && material !== undefined ? async () => (await send(to.id, 'DELETE', `/materials/${material.id}`)) !== null && saved.delete(item.itemKey) : null,
      };
      saved.add(item.itemKey);
    }
    keepCurrentProject(to.id);
  } else if (pictureId !== null) {
    const id = pictureId;
    done = { text: 'Saved for any project', undo: () => removePicture(id) };
  } else {
    const item = ask.item!;
    const already = findPin(workspaceNow().pins, item.itemKey) !== undefined;
    const pin = await savePin(item);
    if (pin === null) return FAILED;
    done = already ? { text: 'Already saved for any project', undo: null } : { text: 'Saved for any project', undo: () => removePin(pin.id) };
  }
  asked = null;
  tell();
  return null;
}

export async function undoSave(): Promise<void> {
  const undo = done?.undo;
  if (undo == null) return;
  done = (await undo()) ? { text: 'Undone', undo: null } : { text: 'This was not undone. Try again.', undo };
  tell();
}
