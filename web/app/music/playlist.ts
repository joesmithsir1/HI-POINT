export interface Track {
  title: string;
  url: string;
}

export function trackTitle(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[a-z0-9]+$/i, '');
  return name
    .split(/[-_ ]+/)
    .filter((word) => word !== '')
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');
}

export function playOrder(count: number, first: number, shuffle: boolean, random: () => number = Math.random): number[] {
  const rest = Array.from({ length: count }, (_, index) => index).filter((index) => index !== first);
  if (shuffle) {
    for (let last = rest.length - 1; last > 0; last -= 1) {
      const pick = Math.floor(random() * (last + 1));
      [rest[last], rest[pick]] = [rest[pick]!, rest[last]!];
    }
    return count === 0 ? [] : [first, ...rest];
  }
  return Array.from({ length: count }, (_, index) => index);
}

export function placeAfter(place: number, count: number, wrap: boolean): number | null {
  if (count === 0) return null;
  if (place + 1 < count) return place + 1;
  return wrap ? 0 : null;
}

export function placeBefore(place: number, count: number): number | null {
  if (count === 0) return null;
  return place > 0 ? place - 1 : count - 1;
}

export function clockTime(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function quickClicks(needed: number, withinMilliseconds: number): (now: number) => boolean {
  let times: number[] = [];
  return (now) => {
    times = [...times, now].slice(-needed);
    if (times.length < needed || now - times[0]! > withinMilliseconds) return false;
    times = [];
    return true;
  };
}
