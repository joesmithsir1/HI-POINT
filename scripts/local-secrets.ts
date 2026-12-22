import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './tools';

export const LOCAL_SECRETS_FILE = join(ROOT, '.dev.vars');

export function ensureLocalSecrets(file = LOCAL_SECRETS_FILE): boolean {
  const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (/^AI_KEY_SECRET=\S+/m.test(current)) return false;
  const line = `AI_KEY_SECRET=${randomBytes(32).toString('base64')}\n`;
  writeFileSync(file, current === '' || current.endsWith('\n') ? `${current}${line}` : `${current}\n${line}`, { mode: 0o600 });
  return true;
}
