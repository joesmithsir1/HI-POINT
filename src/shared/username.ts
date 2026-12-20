const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,31}$/;

export function normalizeUsername(input: string): string | null {
  const username = input.trim().toLowerCase();
  return USERNAME_PATTERN.test(username) ? username : null;
}
