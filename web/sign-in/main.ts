import type { SignInFailure } from '../../src/shared/api';
import { currentTheme, otherTheme, setTheme, themeLabel } from '../shared/theme';
import './sign-in.css';

const form = document.querySelector<HTMLFormElement>('#sign-in')!;
const username = document.querySelector<HTMLInputElement>('#username')!;
const password = document.querySelector<HTMLInputElement>('#password')!;
const message = document.querySelector<HTMLParagraphElement>('#message')!;
const submit = document.querySelector<HTMLButtonElement>('#submit')!;
const themeSwitch = document.querySelector<HTMLButtonElement>('#theme-switch')!;

function showThemeSwitch(): void {
  themeSwitch.textContent = `Switch to ${themeLabel(otherTheme(currentTheme())).toLowerCase()}`;
}

function show(text: string): void {
  message.textContent = text;
  message.hidden = false;
}

function failureText(status: number, failure: SignInFailure | null): string {
  if (status === 401) return 'That username and password do not match.';
  if (status === 429) {
    const minutes = Math.max(1, Math.ceil((failure?.retryAfterSeconds ?? 60) / 60));
    return `Too many wrong passwords. Sign-in is locked for ${minutes} more ${minutes === 1 ? 'minute' : 'minutes'}.`;
  }
  return 'Sign-in is not working right now. Try again in a minute.';
}

async function signIn(): Promise<void> {
  if (username.value.trim() === '' || password.value === '') {
    show('Enter your username and your password.');
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Opening';
  message.hidden = true;
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    if (response.ok) {
      try {
        sessionStorage.setItem('hp-splash', 'play');
      } catch {}
      location.replace('/');
      return;
    }
    const failure = (await response.json().catch(() => null)) as SignInFailure | null;
    show(failureText(response.status, failure));
    password.value = '';
    password.focus();
  } catch {
    show('Sign-in is not working right now. Try again in a minute.');
  }
  submit.disabled = false;
  submit.textContent = 'Enter';
}

const stage = document.querySelector<HTMLDivElement>('#entry-stage')!;
const glow = document.querySelector<HTMLDivElement>('#entry-glow')!;
const LOGO_MS = 2800;
const LOGO_STILL_MS = 1600;
const TURN_MS = 900;
const touch = matchMedia('(pointer: coarse)').matches;

function openForm(): void {
  if (stage.classList.contains('is-open')) return;
  stage.classList.add('is-open');
  document.documentElement.setAttribute('data-lit', '');
  removeEventListener('keydown', openForm);
  if (!touch) setTimeout(() => username.focus(), TURN_MS);
}

function placeGlow(): void {
  const box = stage.getBoundingClientRect();
  glow.style.setProperty('--glow-x', `${box.left + box.width / 2}px`);
  glow.style.setProperty('--glow-y', `${box.top + scrollY + box.height / 2}px`);
}

new ResizeObserver(placeGlow).observe(document.documentElement);
new ResizeObserver(placeGlow).observe(stage);

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
setTimeout(openForm, still ? LOGO_STILL_MS : LOGO_MS);
stage.addEventListener('click', openForm);
addEventListener('keydown', openForm);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void signIn();
});

themeSwitch.addEventListener('click', () => {
  setTheme(otherTheme(currentTheme()));
  showThemeSwitch();
});

showThemeSwitch();
if (!touch) username.focus();
