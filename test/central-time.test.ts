import { describe, expect, it } from 'vitest';
import { centralDate, centralDateTime, centralIsoDate, centralTime } from '../web/shared/central-time';

const JULY_1_2027_1430_UTC = Date.UTC(2027, 6, 1, 14, 30) / 1000;
const JANUARY_1_2027_0300_UTC = Date.UTC(2027, 0, 1, 3, 0) / 1000;

describe('Central time', () => {
  it('writes dates as Month Day, Year', () => {
    expect(centralDate(JULY_1_2027_1430_UTC)).toBe('July 1, 2027');
  });

  it('uses Central daylight time in summer and Central standard time in winter', () => {
    expect(centralTime(JULY_1_2027_1430_UTC)).toBe('9:30 AM');
    expect(centralDateTime(JANUARY_1_2027_0300_UTC)).toBe('December 31, 2026 at 9:00 PM Central');
  });

  it('gives the Central calendar day, not the UTC one', () => {
    expect(centralIsoDate(JANUARY_1_2027_0300_UTC)).toBe('2026-12-31');
    expect(centralIsoDate(JULY_1_2027_1430_UTC)).toBe('2027-07-01');
  });
});
