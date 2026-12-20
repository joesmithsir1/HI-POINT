export interface Turn {
  yaw: number;
  pitch: number;
}

export const MOST_YAW = 0.62;
export const MOST_PITCH = 0.3;

export function sway(seconds: number): Turn {
  return { yaw: 0.36 * Math.sin(seconds * 0.5), pitch: 0.07 * Math.sin(seconds * 0.37 + 1) };
}

export function toward(x: number, y: number): Turn {
  const across = Math.min(1, Math.max(0, x)) - 0.5;
  const down = Math.min(1, Math.max(0, y)) - 0.5;
  return { yaw: across * 2 * MOST_YAW, pitch: down * 2 * MOST_PITCH };
}

export function eased(from: Turn, to: Turn, share: number): Turn {
  return { yaw: from.yaw + (to.yaw - from.yaw) * share, pitch: from.pitch + (to.pitch - from.pitch) * share };
}

export function turnMatrix({ yaw, pitch }: Turn): number[] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];
}

export function fit(width: number, height: number, modelWidth: number, modelHeight: number): [number, number] {
  if (width <= 0 || height <= 0) return [0, 0];
  const perUnit = Math.min(width / modelWidth, height / modelHeight) * 0.9;
  return [(2 * perUnit) / width, (2 * perUnit) / height];
}
