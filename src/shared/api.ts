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

export interface Workspace {
  pins: Pin[];
  todos: Todo[];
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
  path: 300,
  note: 4000,
  todoText: 500,
  pinsPerAccount: 500,
  todosPerAccount: 500,
  passwordMin: 12,
  passwordMax: 200,
} as const;
