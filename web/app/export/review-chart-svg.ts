import { lineLayout } from '../chart-scale';
import { count } from '../format';
import { xmlText } from './xml';

export const CHART_WIDE = 1200;
export const CHART_TALL = 620;
const PAD = { top: 150, right: 110, bottom: 70, left: 100 };
const FONT = 'font-family="Arial, Helvetica, sans-serif"';

export function reviewChartSvg(title: string, note: string, months: Array<{ month: string; reviewsToDate: number }>): string {
  const { ticks, years, xs, ys, line, area, plotWidth, plotHeight } = lineLayout(
    months.map((month) => ({ month: month.month, value: month.reviewsToDate })),
    CHART_WIDE,
    CHART_TALL,
    PAD,
  );
  const grid = ticks
    .map(
      (tick) =>
        `<line x1="${PAD.left}" x2="${PAD.left + plotWidth}" y1="${tick.y}" y2="${tick.y}" stroke="#d4d4d4" stroke-width="1"/><text x="${PAD.left - 14}" y="${tick.y + 6}" text-anchor="end" ${FONT} font-size="18" fill="#474747">${count(tick.value)}</text>`,
    )
    .join('');
  const marks = years
    .map(
      (mark) =>
        `<line x1="${mark.x.toFixed(1)}" x2="${mark.x.toFixed(1)}" y1="${PAD.top}" y2="${PAD.top + plotHeight + 8}" stroke="#d4d4d4" stroke-width="1"/><text x="${mark.x.toFixed(1)}" y="${PAD.top + plotHeight + 34}" text-anchor="middle" ${FONT} font-size="18" fill="#474747">${mark.year}</text>`,
    )
    .join('');
  const endX = xs.at(-1)!;
  const endY = ys.at(-1)!;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CHART_WIDE}" height="${CHART_TALL}" viewBox="0 0 ${CHART_WIDE} ${CHART_TALL}"><rect width="${CHART_WIDE}" height="${CHART_TALL}" fill="#ffffff"/><text x="${PAD.left}" y="62" ${FONT} font-size="30" font-weight="bold" fill="#0a0a0a">${xmlText(title)}</text><text x="${PAD.left}" y="100" ${FONT} font-size="19" fill="#474747">${xmlText(note)}</text>${grid}${marks}<path d="${area}" fill="#0a0a0a" fill-opacity="0.07"/><path d="${line}" fill="none" stroke="#0a0a0a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="7" fill="#00588f"/><text x="${(endX + 16).toFixed(1)}" y="${(endY + 7).toFixed(1)}" ${FONT} font-size="20" font-weight="bold" fill="#0a0a0a">${count(months.at(-1)!.reviewsToDate)}</text></svg>`;
}
