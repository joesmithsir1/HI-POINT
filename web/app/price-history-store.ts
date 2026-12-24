import { useEffect, useState } from 'preact/hooks';
import { navigate } from './router';

export interface ChosenListing {
  storeId: number;
  listingKey: string;
}

export const HISTORY_PATH = '/competitors/price-history';

let chosen: ChosenListing | null = null;
const listeners = new Set<(value: ChosenListing | null) => void>();

export function chooseListing(value: ChosenListing | null): void {
  chosen = value;
  for (const listener of listeners) listener(value);
}

export function openHistory(value: ChosenListing): void {
  chooseListing(value);
  navigate(HISTORY_PATH);
}

export function useChosenListing(): ChosenListing | null {
  const [value, setValue] = useState(chosen);
  useEffect(() => {
    listeners.add(setValue);
    setValue(chosen);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
