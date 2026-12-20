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
