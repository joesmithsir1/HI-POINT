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

export interface ChartPad {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LineLayout {
  ticks: Array<{ value: number; y: number }>;
  years: Array<{ year: number; x: number }>;
  xs: number[];
  ys: number[];
  line: string;
  area: string;
  plotWidth: number;
  plotHeight: number;
}

export function lineLayout(points: Array<{ month: string; value: number }>, width: number, height: number, pad: ChartPad): LineLayout {
  const first = monthNumber(points[0]!.month);
  const last = monthNumber(points.at(-1)!.month);
  const values = niceTicks(Math.max(...points.map((point) => point.value)));
  const top = values.at(-1)!;
  const plotWidth = Math.max(40, width - pad.left - pad.right);
  const plotHeight = height - pad.top - pad.bottom;
  const x = (month: number): number => pad.left + (last === first ? plotWidth / 2 : ((month - first) / (last - first)) * plotWidth);
  const y = (value: number): number => pad.top + plotHeight - (value / top) * plotHeight;
  const xs = points.map((point) => x(monthNumber(point.month)));
  const ys = points.map((point) => y(point.value));
  const line = points.map((_, index) => `${index === 0 ? 'M' : 'L'}${xs[index]!.toFixed(1)} ${ys[index]!.toFixed(1)}`).join(' ');
  const years: Array<{ year: number; x: number }> = [];
  for (let month = first; month <= last; month += 1) if (month % 12 === 0) years.push({ year: month / 12, x: x(month) });
  return {
    ticks: values.map((value) => ({ value, y: y(value) })),
    years,
    xs,
    ys,
    line,
    area: `${line} L${xs.at(-1)!.toFixed(1)} ${y(0)} L${xs[0]!.toFixed(1)} ${y(0)} Z`,
    plotWidth,
    plotHeight,
  };
}
