import {
  closePlayer,
  nextTrack,
  previousTrack,
  seek,
  setVolume,
  stopMusic,
  togglePlaying,
  toggleRepeat,
  toggleShuffle,
  useMusic,
} from '../music/music-store';
import { clockTime } from '../music/playlist';
import { TRACKS } from '../music/tracks';

const ICONS = {
  play: 'M7 4.5v15l12.5-7.5z',
  pause: 'M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z',
  previous: 'M5 5h2.5v14H5zM19.5 5v14L9 12z',
  next: 'M16.5 5H19v14h-2.5zM4.5 5v14L15 12z',
};

function Solid({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function Lined({ paths }: { paths: string[] }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6">
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

const SHUFFLE = ['M3 7h3.5c2 0 3.2 1 4.4 2.8l2.2 4.4c1.2 1.8 2.4 2.8 4.4 2.8H21', 'M3 17h3.5c1.5 0 2.6-.6 3.5-1.7', 'M13.5 8.7c.9-1.1 2-1.7 3.5-1.7H21', 'M18 4l3 3-3 3', 'M18 14l3 3-3 3'];
const REPEAT = ['M17 3l3 3-3 3', 'M20 6H8a4 4 0 0 0-4 4v2', 'M7 21l-3-3 3-3', 'M4 18h12a4 4 0 0 0 4-4v-2'];

export function MusicPlayer() {
  const music = useMusic();
  const track = TRACKS[music.track];

  if (!music.open) {
    if (!music.playing) return null;
    return (
      <button data-hint="Stops the song" class="button button-small music-stop" type="button" onClick={stopMusic}>
        Stop music
      </button>
    );
  }
  if (track === undefined) return null;

  return (
    <section class="plate music-player" role="dialog" aria-label="Music player">
      <header class="music-head">
        <h2>Music</h2>
        <button data-hint="Closes the player" class="button button-small" type="button" onClick={closePlayer}>
          Close
        </button>
      </header>
      <p class="music-title">{track.title}</p>
      <p class="music-count">
        Track {music.track + 1} of {TRACKS.length}
      </p>
      <div class="music-progress">
        <input
          class="music-range"
          type="range"
          min="0"
          max={Math.max(1, Math.floor(music.duration))}
          step="1"
          value={Math.floor(music.position)}
          aria-label="Position in the track"
          aria-valuetext={`${clockTime(music.position)} of ${clockTime(music.duration)}`}
          onInput={(event) => seek(Number(event.currentTarget.value))}
        />
        <span>{clockTime(music.position)}</span>
        <span>{clockTime(music.duration)}</span>
      </div>
      <div class="music-transport">
        <button class="music-key" type="button" aria-label="Shuffle" title="Shuffle" aria-pressed={music.shuffle} onClick={toggleShuffle}>
          <Lined paths={SHUFFLE} />
        </button>
        <button class="music-key" type="button" aria-label="Previous track" title="Previous track" onClick={previousTrack}>
          <Solid path={ICONS.previous} />
        </button>
        <button class="music-key music-key-main" type="button" aria-label={music.playing ? 'Pause' : 'Play'} title={music.playing ? 'Pause' : 'Play'} onClick={togglePlaying}>
          <Solid path={music.playing ? ICONS.pause : ICONS.play} />
        </button>
        <button class="music-key" type="button" aria-label="Next track" title="Next track" onClick={nextTrack}>
          <Solid path={ICONS.next} />
        </button>
        <button class="music-key" type="button" aria-label="Repeat" title="Repeat" aria-pressed={music.repeat} onClick={toggleRepeat}>
          <Lined paths={REPEAT} />
        </button>
      </div>
      <label class="music-volume">
        <span>Volume</span>
        <input
          class="music-range"
          type="range"
          min="0"
          max="100"
          step="1"
          value={Math.round(music.volume * 100)}
          aria-valuetext={`${Math.round(music.volume * 100)} percent`}
          onInput={(event) => setVolume(Number(event.currentTarget.value) / 100)}
        />
        <span class="music-volume-value">{Math.round(music.volume * 100)}%</span>
      </label>
    </section>
  );
}
