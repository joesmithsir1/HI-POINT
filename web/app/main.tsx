import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SessionInfo, VersionInfo } from '../../src/shared/api';
import { centralDateTime } from '../shared/central-time';
import logo from '../shared/hi-pointe-logo.webp';
import { currentTheme, otherTheme, setTheme, themeLabel, type Theme } from '../shared/theme';
import './app.css';

async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(path);
  if (response.status === 401) {
    location.replace('/sign-in');
    return null;
  }
  return response.ok ? ((await response.json()) as T) : null;
}

async function signOut(): Promise<void> {
  await fetch('/api/session', { method: 'DELETE' });
  location.replace('/sign-in');
}

function App() {
  const [theme, setCurrentTheme] = useState<Theme>(currentTheme());
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [version, setVersion] = useState<VersionInfo | null>(null);

  useEffect(() => {
    void read<SessionInfo>('/api/session').then(setSession);
    void read<VersionInfo>('/api/version').then(setVersion);
  }, []);

  function switchTheme(): void {
    const next = otherTheme(theme);
    setTheme(next);
    setCurrentTheme(next);
  }

  return (
    <>
      <header class="masthead">
        <div class="crest masthead-crest">
          <img src={logo} alt="Hi-Pointe Cannabis" width="960" height="484" />
        </div>
        <div class="masthead-actions">
          <button class="button theme-switch" type="button" onClick={switchTheme}>
            Switch to {themeLabel(otherTheme(theme)).toLowerCase()}
          </button>
          <button class="button" type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </header>
      <main class="plate signed-in">
        <h1>Signed in</h1>
        <dl class="facts">
          <dt>Account</dt>
          <dd>{session === null ? 'Loading' : `${session.displayName} (${session.username})`}</dd>
          <dt>Session ends</dt>
          <dd>{session === null ? 'Loading' : centralDateTime(session.expiresAt)}</dd>
          <dt>Site version</dt>
          <dd>{version === null ? 'Loading' : version.version}</dd>
        </dl>
      </main>
    </>
  );
}

render(<App />, document.querySelector('#app')!);
