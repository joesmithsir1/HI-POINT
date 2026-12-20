export function monthNumber(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

export function niceTicks(highest: number, wanted = 4): number[] {
  if (highest <= 0) return [0, 1];
  const rough = highest / wanted;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough)!;
  const whole = Math.max(1, Math.round(step));
  const ticks: number[] = [];
  for (let value = 0; value < highest + whole; value += whole) ticks.push(value);
  return ticks;
}

export function nearestIndex(positions: number[], target: number): number {
  let best = 0;
  for (let index = 1; index < positions.length; index += 1) {
    if (Math.abs(positions[index]! - target) < Math.abs(positions[best]! - target)) best = index;
  }
  return best;
}
