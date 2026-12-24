import { useEffect, useState } from 'preact/hooks';
import { LIMITS, type NewPassword, type Person, type SignInFailure } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { api } from '../api';
import { ConfirmButton } from './ConfirmButton';

const FAILURES: Record<number, string> = {
  400: 'Enter a username of 2 to 64 letters, numbers, spaces or . - _ @ +, and a name.',
  403: 'That is not allowed, or your password was entered too long ago. Try again.',
  409: 'That username is already used, or the site has all the accounts it can hold.',
};

export function People({ username }: { username: string }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [own, setOwn] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [name, setName] = useState('');
  const [countsOnly, setCountsOnly] = useState(false);
  const [made, setMade] = useState<{ username: string; password: string } | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api<Person[]>('GET', '/api/people').then((result) => {
      if (result.ok && result.data !== null) setPeople(result.data);
      else setStatus('The list of people did not load. Reload this page.');
    });
  }, []);

  async function act<T>(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<T | null> {
    if (own === '') {
      setStatus('Enter your own password first.');
      return null;
    }
    setBusy(true);
    setStatus('');
    setMade(null);
    const confirmed = await api<SignInFailure>('POST', '/api/password/confirm', { currentPassword: own });
    const result = confirmed.ok ? await api<T>(method, path, body) : null;
    setBusy(false);
    if (result?.ok && result.data !== null) {
      setOwn('');
      return result.data;
    }
    if (confirmed.status === 401 && confirmed.data?.error === 'wrong_credentials') setStatus('Your own password is not right.');
    else if (confirmed.status === 401) location.replace('/sign-in');
    else if (confirmed.status === 429) setStatus('Too many wrong passwords. Try again in 15 minutes.');
    else setStatus(FAILURES[result?.status ?? 0] ?? 'This was not done. Try again in a minute.');
    return null;
  }

  function show(answer: NewPassword): void {
    setPeople(answer.people);
    setMade({ username: answer.username, password: answer.password });
  }

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (newUsername.trim() === '' || name.trim() === '') return setStatus('Enter a username and the name to show.');
    const answer = await act<NewPassword>('POST', '/api/people', { username: newUsername, name, countsOnly });
    if (answer === null) return;
    show(answer);
    setNewUsername('');
    setName('');
    setCountsOnly(false);
  }

  async function reset(person: Person): Promise<void> {
    const answer = await act<NewPassword>('POST', `/api/people/${person.id}/password`);
    if (answer !== null) show(answer);
  }

  async function remove(person: Person): Promise<void> {
    const left = await act<Person[]>('DELETE', `/api/people/${person.id}`);
    if (left === null) return;
    setPeople(left);
    setStatus(`${person.name} was removed.`);
  }

  async function copy(password: string): Promise<void> {
    const copied = await navigator.clipboard.writeText(password).then(
      () => true,
      () => false,
    );
    setStatus(copied ? 'Copied.' : 'This was not copied. Select it and copy it.');
  }

  return (
    <section class="panel-section people">
      <h4>People</h4>
      <p class="basis">Each person opens the whole site, or only the customer count form for the counter. Only an account that manages people sees this list.</p>
      <form class="panel-form" onSubmit={(event) => void add(event)}>
        <input class="visually-hidden" type="text" autocomplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" />
        <div class="field">
          <label for="people-own">Your own password, for any change here</label>
          <input id="people-own" type="password" autocomplete="current-password" value={own} onInput={(event) => setOwn(event.currentTarget.value)} />
        </div>
        <ul class="people-list">
          {(people ?? []).map((person) => (
            <li key={person.id}>
              <span class="people-name">{person.name}</span>
              <span class="people-detail">
                {person.username}. {person.countsOnly ? 'Customer count form only. ' : ''}
                {person.lastSignIn === null ? 'Not signed in now' : `Signed in since ${centralDate(person.lastSignIn)}`}
              </span>
              {!person.manages && (
                <span class="people-actions">
                  <button data-hint="Makes a new password for this person and signs them out everywhere" class="button button-small" type="button" disabled={busy} aria-label={`New password: ${person.name}`} onClick={() => void reset(person)}>
                    New password
                  </button>
                  <ConfirmButton label="Remove" confirmLabel="Confirm removal" describes={person.name} onConfirm={() => void remove(person)} />
                </span>
              )}
            </li>
          ))}
        </ul>
        {made !== null && (
          <div class="people-made" role="status">
            <p>
              Password for <strong>{made.username}</strong>. It is shown once. Give it to them, and they can change it here in Settings.
            </p>
            <code>{made.password}</code>
            <button data-hint="Copies this password" class="button button-small" type="button" onClick={() => void copy(made.password)}>
              Copy
            </button>
          </div>
        )}
        <div class="field">
          <label for="people-username">Username for a new person</label>
          <input id="people-username" type="text" autocomplete="off" autocapitalize="none" maxLength={64} value={newUsername} onInput={(event) => setNewUsername(event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for="people-name">Name to show</label>
          <input id="people-name" type="text" autocomplete="off" maxLength={LIMITS.displayName} value={name} onInput={(event) => setName(event.currentTarget.value)} />
        </div>
        <label class="item-check">
          <input type="checkbox" checked={countsOnly} onChange={(event) => setCountsOnly(event.currentTarget.checked)} />
          This account opens only the customer count form
        </label>
        <p class="form-status" role="status">
          {status}
        </p>
        <button data-hint="Makes an account and shows its password once" class="button" type="submit" disabled={busy}>
          Add this person
        </button>
      </form>
    </section>
  );
}
