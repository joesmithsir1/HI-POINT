import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { DeskKind, PinInput } from '../../src/shared/api';

export interface DeskOffer {
  kind: DeskKind;
  refKey: string;
  title: string;
  pin?: PinInput;
  partner?: { name: string; organization: string; role: string; contact: string };
}

export interface DeskHands {
  inProject: boolean;
  can: (offer: DeskOffer) => boolean;
  placed: (offer: DeskOffer) => boolean;
  place: (offer: DeskOffer) => Promise<boolean>;
}

export const DeskContext = createContext<DeskHands | null>(null);

export function useDeskHands(): DeskHands | null {
  return useContext(DeskContext);
}

export const DESK_OPEN_EVENT = 'hp-desk-open';

export function showWorkspaceSection(id: string): void {
  const event = new CustomEvent(DESK_OPEN_EVENT, { detail: id, cancelable: true });
  if (dispatchEvent(event)) {
    const section = document.getElementById(id.replace(/^#/, ''));
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
