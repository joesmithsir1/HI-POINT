import { accountRemovalStatements } from '../src/shared/account-removal';
import { generatePassword } from '../src/shared/new-password';
import { hashPassword } from '../src/shared/password';
import { normalizeUsername } from '../src/shared/username';
import { runTool } from './tools';

const USAGE = `Commands:
  npm run account -- add "<username>" "<display name>"   Creates an account and prints its password once. Without a display name, the username as typed is shown
  npm run account -- reset <username>                  Replaces the password, ends that account's sessions, prints the new password once
  npm run account -- remove <username>                 Deletes the account, its sessions and its own workspace items. Its shared projects pass to another member
  npm run account -- song <username> on                Plays the first sign-in song once for this account, at its next sign-in
  npm run account -- song <username> off               Turns the first sign-in song off for this account
  npm run account -- manager <username> on             Lets this account add people, replace their passwords and remove them, in Settings
  npm run account -- manager <username> off            Takes that away
  npm run account -- list                              Lists accounts
Add --remote at the end to act on the live Cloudflare database instead of the local one.`;

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const target: string[] = [];
const positional: string[] = [];
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i]!;
  if (arg === '--remote') target.push('--remote');
  else if (arg === '--persist-to') target.push('--local', '--persist-to', args[(i += 1)] ?? fail(USAGE));
  else positional.push(arg);
}
if (target.length === 0) target.push('--local');

function execute(sql: string): Array<Record<string, unknown>> {
  const result = runTool('wrangler', ['d1', 'execute', 'DB', ...target, '--json', '--command', sql]);
  if (!result.ok) {
    if (result.output.includes('no such table')) fail('The database has no tables yet. Run: npm run migrate');
    fail(result.output.trim());
  }
  const parsed = JSON.parse(result.stdout.slice(result.stdout.indexOf('['))) as Array<{ results?: Array<Record<string, unknown>> }>;
  return parsed.at(-1)?.results ?? [];
}

function requireUsername(input: string | undefined): string {
  const username = normalizeUsername(input ?? '');
  if (username === null) fail('A username is 2 to 64 characters: letters, numbers, spaces and . - _ @ +, starting and ending with a letter or number.');
  return username;
}

function exists(username: string): boolean {
  return execute(`SELECT id FROM accounts WHERE username = ${quote(username)};`).length === 1;
}

async function main(): Promise<void> {
  const [command, usernameInput, displayNameInput] = positional;

  if (command === 'list') {
    const rows = execute('SELECT username, display_name, manages_accounts, welcome_song, welcome_played_at FROM accounts ORDER BY username;');
    if (rows.length === 0) console.log('No accounts.');
    for (const row of rows) {
      const song = row.welcome_song === 1 ? `  First sign-in song: ${row.welcome_played_at === null ? 'due' : 'played'}` : '';
      console.log(`${String(row.username)}  ${String(row.display_name)}${row.manages_accounts === 1 ? '  Manages people' : ''}${song}`);
    }
    return;
  }

  if (command === 'add') {
    const username = requireUsername(usernameInput);
    const displayName = (displayNameInput ?? usernameInput ?? '').trim().replace(/\s+/g, ' ');
    if (displayName === '' || displayName.length > 80 || /[\u0000-\u001f]/.test(displayName)) fail('Give a display name in quotes, up to 80 characters.');
    if (exists(username)) fail(`An account named ${username} already exists.`);
    const password = generatePassword();
    const record = await hashPassword(password);
    const now = Math.floor(Date.now() / 1000);
    execute(
      `INSERT INTO accounts (username, display_name, password_hash, password_salt, password_iterations, created_at)
       VALUES (${quote(username)}, ${quote(displayName)}, ${quote(record.hash)}, ${quote(record.salt)}, ${record.iterations}, ${now});`,
    );
    console.log(
      `Account created.\nUsername: ${displayName === username ? username : `${username} (shown as ${displayName})`}\nPassword: ${password}\nThis password is shown once and is not stored anywhere readable. Change it in Settings and reference, under Password.`,
    );
    return;
  }

  if (command === 'reset') {
    const username = requireUsername(usernameInput);
    if (!exists(username)) fail(`There is no account named ${username}.`);
    const password = generatePassword();
    const record = await hashPassword(password);
    execute(
      `UPDATE accounts SET password_hash = ${quote(record.hash)}, password_salt = ${quote(record.salt)}, password_iterations = ${record.iterations}
       WHERE username = ${quote(username)};
       DELETE FROM sessions WHERE account_id = (SELECT id FROM accounts WHERE username = ${quote(username)});
       DELETE FROM sign_in_failures WHERE subject = ${quote(`account:${username}`)};`,
    );
    console.log(`Password replaced and existing sessions ended.\nUsername: ${username}\nPassword: ${password}\nThis password is shown once and is not stored anywhere readable.`);
    return;
  }

  if (command === 'song') {
    const username = requireUsername(usernameInput);
    if (displayNameInput !== 'on' && displayNameInput !== 'off') fail(USAGE);
    if (!exists(username)) fail(`There is no account named ${username}.`);
    execute(`UPDATE accounts SET welcome_song = ${displayNameInput === 'on' ? 1 : 0}, welcome_played_at = NULL WHERE username = ${quote(username)};`);
    console.log(displayNameInput === 'on' ? `The first sign-in song will play once for ${username}, at the next sign-in.` : `The first sign-in song is off for ${username}.`);
    return;
  }

  if (command === 'manager') {
    const username = requireUsername(usernameInput);
    if (displayNameInput !== 'on' && displayNameInput !== 'off') fail(USAGE);
    if (!exists(username)) fail(`There is no account named ${username}.`);
    execute(`UPDATE accounts SET manages_accounts = ${displayNameInput === 'on' ? 1 : 0} WHERE username = ${quote(username)};`);
    console.log(displayNameInput === 'on' ? `${username} can now add and remove people in Settings.` : `${username} can no longer add or remove people in Settings.`);
    return;
  }

  if (command === 'remove') {
    const username = requireUsername(usernameInput);
    if (!exists(username)) fail(`There is no account named ${username}.`);
    const id = Number(execute(`SELECT id FROM accounts WHERE username = ${quote(username)};`)[0]!.id);
    const owned = execute(
      `SELECT projects.title, (SELECT accounts.display_name FROM project_members JOIN accounts ON accounts.id = project_members.account_id
         WHERE project_members.project_id = projects.id AND project_members.account_id <> ${id} ORDER BY project_members.added_at, project_members.account_id LIMIT 1) AS next_owner
       FROM projects WHERE projects.owner_id = ${id} ORDER BY projects.id;`,
    );
    execute(`${accountRemovalStatements(String(id)).join(';\n')};`);
    console.log(`Account ${username} removed.`);
    for (const row of owned) {
      console.log(row.next_owner === null ? `Project deleted, it had no other member: ${String(row.title)}` : `Project now owned by ${String(row.next_owner)}: ${String(row.title)}`);
    }
    return;
  }

  fail(USAGE);
}

await main();
