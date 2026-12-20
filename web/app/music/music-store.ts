import { useEffect, useState } from 'preact/hooks';
import { api } from '../api';
import { placeAfter, placeBefore, playOrder } from './playlist';
import { TRACKS, WELCOME_TRACK } from './tracks';

export interface MusicState {
  open: boolean;
  playing: boolean;
  track: number;
  position: number;
  duration: number;
  volume: number;
  repeat: boolean;
  shuffle: boolean;
}

const RESTART_AFTER_SECONDS = 3;

let state: MusicState = { open: false, playing: false, track: WELCOME_TRACK, position: 0, duration: 0, volume: 0.7, repeat: false, shuffle: false };
let audio: HTMLAudioElement | null = null;
let order = playOrder(TRACKS.length, WELCOME_TRACK, false);
let place = Math.max(0, order.indexOf(WELCOME_TRACK));
let welcomeAsked = false;
const listeners = new Set<() => void>();

function set(change: Partial<MusicState>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

function player(): HTMLAudioElement {
  if (audio !== null) return audio;
  const element = new Audio();
  element.preload = 'auto';
  element.volume = state.volume;
  element.addEventListener('play', () => set({ playing: true }));
  element.addEventListener('pause', () => set({ playing: false }));
  element.addEventListener('timeupdate', () => set({ position: element.currentTime }));
  element.addEventListener('durationchange', () => set({ duration: Number.isFinite(element.duration) ? element.duration : 0 }));
  element.addEventListener('ended', trackEnded);
  audio = element;
  return element;
}

function load(nextPlace: number): void {
  place = nextPlace;
  const track = order[place]!;
  player().src = TRACKS[track]!.url;
  set({ track, position: 0, duration: 0 });
}

async function start(): Promise<boolean> {
  const element = player();
  if (element.getAttribute('src') === null) load(place);
  try {
    await element.play();
    return true;
  } catch {
    return false;
  }
}

function trackEnded(): void {
  const next = state.open ? placeAfter(place, order.length, state.repeat) : null;
  if (next === null) {
    set({ playing: false, position: 0 });
    return;
  }
  if (next === 0 && state.shuffle) order = playOrder(TRACKS.length, order[0]!, true);
  load(next);
  void start();
}

export function playWelcome(): void {
  if (welcomeAsked || TRACKS.length === 0) return;
  welcomeAsked = true;
  const onGesture = (): void => void begin();
  const begin = async (): Promise<void> => {
    if (state.playing || state.open) {
      done();
      return;
    }
    if (await start()) done();
  };
  const done = (): void => {
    document.removeEventListener('pointerdown', onGesture);
    document.removeEventListener('keydown', onGesture);
    void api('POST', '/api/welcome', {});
  };
  document.addEventListener('pointerdown', onGesture);
  document.addEventListener('keydown', onGesture);
  void begin();
}

export function openPlayer(): void {
  if (TRACKS.length === 0) return;
  set({ open: true });
  if (!state.playing) void start();
}

export function closePlayer(): void {
  stopMusic();
  set({ open: false });
}

export function stopMusic(): void {
  if (audio === null) return;
  audio.pause();
  audio.currentTime = 0;
  set({ playing: false, position: 0 });
}

export function togglePlaying(): void {
  if (state.playing) player().pause();
  else void start();
}

export function nextTrack(): void {
  const next = placeAfter(place, order.length, true);
  if (next === null) return;
  load(next);
  void start();
}

export function previousTrack(): void {
  const element = player();
  const previous = placeBefore(place, order.length);
  if (previous === null) return;
  if (element.currentTime > RESTART_AFTER_SECONDS || order.length === 1) element.currentTime = 0;
  else load(previous);
  void start();
}

export function seek(seconds: number): void {
  player().currentTime = seconds;
  set({ position: seconds });
}

export function setVolume(volume: number): void {
  player().volume = volume;
  set({ volume });
}

export function toggleRepeat(): void {
  set({ repeat: !state.repeat });
}

export function toggleShuffle(): void {
  const shuffle = !state.shuffle;
  order = playOrder(TRACKS.length, state.track, shuffle);
  place = order.indexOf(state.track);
  set({ shuffle });
}

export function useMusic(): MusicState {
  const [current, setCurrent] = useState(state);
  useEffect(() => {
    const update = (): void => setCurrent(state);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return current;
}
