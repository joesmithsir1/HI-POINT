export interface SessionInfo {
  username: string;
  displayName: string;
  expiresAt: number;
}

export interface VersionInfo {
  version: string;
}

export type SignInError = 'wrong_credentials' | 'locked' | 'bad_request';

export interface SignInFailure {
  error: SignInError;
  retryAfterSeconds?: number;
}

export interface Fact {
  slug: string;
  category: string;
  path: string;
  label: string;
  value: string;
  basis: string;
}

export interface Pin {
  id: number;
  itemKey: string;
  title: string;
  detail: string;
  path: string;
  note: string;
  createdAt: number;
  doneAt: number | null;
}

export interface Todo {
  id: number;
  text: string;
  createdAt: number;
  doneAt: number | null;
}

export type CalendarKind = 'event' | 'reminder';

export interface CalendarItem {
  id: number;
  kind: CalendarKind;
  title: string;
  onDate: string;
  atTime: string | null;
  note: string;
  createdAt: number;
  doneAt: number | null;
}

export interface CalendarInput {
  kind: CalendarKind;
  title: string;
  onDate: string;
  atTime: string | null;
  note: string;
}

export interface JournalEntry {
  id: number;
  entryDate: string;
  text: string;
  createdAt: number;
}

export interface Workspace {
  pins: Pin[];
  todos: Todo[];
  calendar: CalendarItem[];
  journal: JournalEntry[];
}

export interface Deal {
  id: number;
  category: string;
  brand: string;
  productName: string;
  formWeight: string;
  listPrice: number;
  promoPrice: number;
  percentOff: number;
  outTheDoorAdultUse: number;
  outTheDoorMedical: number;
}

export interface StoreDeals {
  store: string;
  milesFromHiPointe: number;
  singleItemsOnPromotion: number;
  deals: Deal[];
}

export interface DealsReport {
  capturedOn: string | null;
  stores: StoreDeals[];
}

export type NewsScope = 'national' | 'missouri';

export interface NewsItem {
  id: number;
  source: string;
  title: string;
  url: string;
  publishedAt: number;
}

export interface NewsSourceState {
  name: string;
  attemptedAt: number | null;
  ok: boolean;
}

export interface NewsReport {
  national: NewsItem[];
  missouri: NewsItem[];
  sources: NewsSourceState[];
  stale: boolean;
}

export interface SiteStatus {
  checkedAt: number;
  database: { ok: boolean };
  menus: { ok: boolean; stores: number; storesCaptured: number; capturedOn: string | null };
  facts: { ok: boolean; count: number };
  news: { ok: boolean; sources: number; sourcesRead: number; lastCheckedAt: number | null };
}

export interface PinInput {
  itemKey: string;
  title: string;
  detail: string;
  path: string;
}

export const LIMITS = {
  itemKey: 200,
  title: 200,
  detail: 1000,
  path: 600,
  note: 4000,
  todoText: 500,
  pinsPerAccount: 500,
  todosPerAccount: 500,
  calendarNote: 2000,
  calendarItemsPerAccount: 2000,
  journalText: 8000,
  journalEntriesPerAccount: 2000,
  journalEntriesShown: 100,
  dealsPerStore: 5,
  newsShown: 12,
  passwordMin: 12,
  passwordMax: 200,
} as const;
