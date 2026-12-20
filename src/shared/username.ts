const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._@+ -]{0,62}[a-z0-9]$/;

export function normalizeUsername(input: string): string | null {
  const username = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return USERNAME_PATTERN.test(username) ? username : null;
}
