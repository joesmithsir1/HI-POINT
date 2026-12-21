import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type SessionInfo, type SignInFailure, type VersionInfo } from '../../../src/shared/api';
import { centralDateTime } from '../../shared/central-time';
import { currentTheme, setTheme, themeLabel, type Theme } from '../../shared/theme';
import { api } from '../api';
import { AreaEvents } from './AreaEvents';
import { CompanyDirectory } from './CompanyDirectory';

export type PanelView = 'settings' | 'reference';

const ORGANIZATION_KINDS = [
  'Nonprofits, charities and community organizations',
  'Cannabis-friendly businesses',
  'Local publications',
  'Cannabis organizations',
  'Government offices and authorities',
];

interface SidePanelProps {
  view: PanelView | null;
  onClose: () => void;
  session: SessionInfo | null;
  version: VersionInfo | null;
}

async function signOut(): Promise<void> {
  await api<null>('DELETE', '/api/session');
  location.replace('/sign-in');
}

function PasswordForm({ username }: { username: string }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: Event): Promise<void> {
    event.preventDefault();
    if (current === '') return setStatus('Enter your current password.');
    if (next.length < LIMITS.passwordMin) return setStatus(`The new password needs at least ${LIMITS.passwordMin} characters.`);
    if (next !== repeat) return setStatus('The two new passwords do not match.');
    if (next === current) return setStatus('The new password is the same as the current one.');
    setBusy(true);
    const result = await api<SignInFailure>('POST', '/api/password', { currentPassword: current, newPassword: next });
    setBusy(false);
    if (result.ok) {
      setCurrent('');
      setNext('');
      setRepeat('');
      return setStatus('Password changed. Your other devices were signed out.');
    }
    if (result.status === 401 && result.data?.error === 'wrong_credentials') return setStatus('The current password is not right.');
    if (result.status === 401) return location.replace('/sign-in');
    if (result.status === 429) {
      const minutes = Math.max(1, Math.ceil((result.data?.retryAfterSeconds ?? 60) / 60));
      return setStatus(`Too many wrong passwords. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
    }
    setStatus('The password was not changed. Try again in a minute.');
  }

  return (
    <form class="panel-form" onSubmit={(event) => void submit(event)}>
      <input class="visually-hidden" type="text" autocomplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" />
      <div class="field">
        <label for="password-current">Current password</label>
        <input id="password-current" type="password" autocomplete="current-password" value={current} onInput={(event) => setCurrent(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="password-new">New password, {LIMITS.passwordMin} characters or more</label>
        <input id="password-new" type="password" autocomplete="new-password" value={next} onInput={(event) => setNext(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="password-repeat">New password again</label>
        <input id="password-repeat" type="password" autocomplete="new-password" value={repeat} onInput={(event) => setRepeat(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <button data-hint="Changes your password and signs out your other devices" class="button" type="submit" disabled={busy}>
        Change password
      </button>
    </form>
  );
}

export function SidePanel({ view, onClose, session, version }: SidePanelProps) {
  const open = view !== null;
  const [theme, setCurrentTheme] = useState<Theme>(currentTheme());
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    heading.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [view]);

  function choose(next: Theme): void {
    setTheme(next);
    setCurrentTheme(next);
  }

  return (
    <>
      <div class="panel-scrim" hidden={!open} onClick={onClose} />
      <aside class="panel" id="side-panel" aria-labelledby="panel-title" hidden={!open}>
        <header class="panel-head">
          <h2 id="panel-title" tabIndex={-1} ref={heading}>
            {view === 'reference' ? 'Reference' : 'Settings'}
          </h2>
          <button data-hint="Closes this panel" class="button button-small" type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <div class="panel-body">
          {view === 'settings' && (
            <>
              <section class="panel-section">
                <h4>Appearance</h4>
                <div class="segmented" role="group" aria-label="Appearance">
                  {(['dark', 'light'] as const).map((option) => (
                    <button key={option} type="button" class="segment" aria-pressed={theme === option} onClick={() => choose(option)}>
                      {themeLabel(option)}
                    </button>
                  ))}
                </div>
              </section>
              <section class="panel-section">
                <h4>Account</h4>
                <dl class="panel-facts">
                  <dt>Signed in as</dt>
                  <dd>{session === null ? '' : `${session.displayName} (${session.username})`}</dd>
                  <dt>Session ends</dt>
                  <dd>{session === null ? '' : centralDateTime(session.expiresAt)}</dd>
                  <dt>Site version</dt>
                  <dd class="panel-version">{version?.version ?? ''}</dd>
                </dl>
                <button data-hint="Signs you out on this device" class="button" type="button" onClick={() => void signOut()}>
                  Sign out
                </button>
              </section>
              <section class="panel-section">
                <h4>Password</h4>
                <PasswordForm username={session?.username ?? ''} />
              </section>
            </>
          )}
          {view === 'reference' && (
            <>
              <section class="panel-section">
                <h4>Business and community organizations</h4>
                {ORGANIZATION_KINDS.map((kind) => (
                  <div class="panel-kind" key={kind}>
                    <h5>{kind}</h5>
                    <p class="empty">None loaded yet.</p>
                  </div>
                ))}
              </section>
              <section class="panel-section">
                <h4>St. Louis events</h4>
                <AreaEvents />
              </section>
              <section class="panel-section">
                <h4>St. Louis cannabis companies</h4>
                <CompanyDirectory />
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
