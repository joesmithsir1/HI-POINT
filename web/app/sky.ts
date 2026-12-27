const ST_LOUIS = { latitude: 38.6306, longitude: -90.3046 };
const RAD = Math.PI / 180;
const DAY = 86_400;
const HORIZON = -0.833;
const TILT = 23.4393 * RAD;

const wrap = (degrees: number): number => ((degrees % 360) + 360) % 360;

export function sunHeight(seconds: number): number {
  const days = seconds / DAY - 10_957.5;
  const anomaly = wrap(357.529 + 0.98560028 * days) * RAD;
  const longitude = wrap(280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const ascension = Math.atan2(Math.sin(longitude) * Math.cos(TILT), Math.cos(longitude));
  const declination = Math.asin(Math.sin(TILT) * Math.sin(longitude));
  const turned = wrap(280.46062 + 360.98564737 * days + ST_LOUIS.longitude) * RAD - ascension;
  const here = ST_LOUIS.latitude * RAD;
  return Math.asin(Math.sin(here) * Math.sin(declination) + Math.cos(here) * Math.cos(declination) * Math.cos(turned)) / RAD;
}

export function nextSunChange(seconds: number): { at: number; kind: 'sunrise' | 'sunset' } {
  const up = sunHeight(seconds) > HORIZON;
  let after = seconds;
  while (sunHeight(after) > HORIZON === up) after += 600;
  let before = after - 600;
  while (after - before > 1) {
    const middle = (before + after) / 2;
    if (sunHeight(middle) > HORIZON === up) before = middle;
    else after = middle;
  }
  return { at: Math.round(after), kind: up ? 'sunset' : 'sunrise' };
}
