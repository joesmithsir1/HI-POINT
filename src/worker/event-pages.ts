import { isIsoDate } from '../shared/dates';
import type { Fetcher } from './ai-providers';
import { ReadFailure } from './league-reads';
import { decode } from './news-feed';

export interface ListedEvent {
  key: string;
  name: string;
  place: string;
  cost: string;
  startsOn: string;
  endsOn: string;
  hours: string;
  repeats: boolean;
  kinds: string[];
  link: string;
}

const MAX_PAGE_CHARACTERS = 4_000_000;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const TIME = '\\d{1,2}:\\d{2} ?[ap]m';
const DAY = `(${MONTH}) (\\d{1,2})(?:, (\\d{4}))?(?!\\d)(?: @ (${TIME}))?`;
const LISTED = new RegExp(`\\b${DAY}(?: ?[-–] ?(?:${DAY}|(${TIME})|(\\d{1,2})(?:, (\\d{4}))?(?!\\d)))?`, 'i');
const CITY_LINK = /<a\b[^>]*\bhref=["'](https:\/\/explorestlouis\.com\/event\/([^"'/?#]+)[^"'?#]*)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
const PARK_LINK = /<a\b[^>]*\bhref=["'](?:https:\/\/www\.forestparkforever\.org)?(\/calendar\/\d{4}\/([\w-]+))[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
const PARK_DATE = new RegExp(`\\b(${MONTH}) (\\d{1,2}), (\\d{4})`, 'gi');
const PARK_MOMENT = new RegExp(`(?:\\b[a-z]+day, |\\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), )?\\b(?:${MONTH}) \\d{1,2}, \\d{4}|\\b\\d{1,2}:\\d{2}(?: ?[ap]m)?\\b`, 'gi');
const YEAR_AHEAD_DAYS = 330;

export async function readPage(fetcher: Fetcher, url: string, missingIsEmpty = false): Promise<string> {
  const { hostname } = new URL(url);
  let response: Response;
  try {
    response = await fetcher(url, { method: 'GET', headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ReadFailure(`${hostname} could not be reached`);
  }
  if (missingIsEmpty && response.status === 404) return '';
  if (!response.ok) throw new ReadFailure(`${hostname} answered ${response.status}`);
  const page = await response.text();
  if (page.length > MAX_PAGE_CHARACTERS) throw new ReadFailure(`${hostname} sent a page that is too large`);
  return page;
}

function words(html: string): string {
  return decode(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function iso(year: number, month: string, day: string): string {
  const index = MONTHS.findIndex((name) => name.startsWith(month.slice(0, 3).toLowerCase()));
  return `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

const clock = (time: string | undefined): string => (time === undefined ? '' : time.replace(/ ?([ap]m)$/i, (_whole, half: string) => ` ${half.toUpperCase()}`));

function hoursOf(from: string, to: string): string {
  return from === '' ? '' : to === '' ? from : `${from} to ${to}`;
}

export interface ListedDates {
  startsOn: string;
  endsOn: string;
  hours: string;
}

function thisYear(month: string, day: string, today: string): string {
  const year = Number(today.slice(0, 4));
  const date = iso(year, month, day);
  const away = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  return away > YEAR_AHEAD_DAYS ? iso(year - 1, month, day) : date;
}

export function listedDates(text: string, today: string): ListedDates | null {
  const match = LISTED.exec(text);
  if (match === null) return null;
  const [, month, day, year, from, endMonth, endDay, endYear, , until, lastDay, lastYear] = match;
  const startMonth = month!;
  let startsOn = year === undefined ? thisYear(startMonth, day!, today) : iso(Number(year), startMonth, day!);
  let endsOn = startsOn;
  if (endMonth !== undefined) endsOn = endYear === undefined ? thisYear(endMonth, endDay!, today) : iso(Number(endYear), endMonth, endDay!);
  else if (lastDay !== undefined) endsOn = lastYear === undefined ? `${startsOn.slice(0, 8)}${lastDay.padStart(2, '0')}` : iso(Number(lastYear), startMonth, lastDay);
  if (year === undefined && endsOn.slice(0, 4) !== startsOn.slice(0, 4)) startsOn = iso(Number(endsOn.slice(0, 4)), startMonth, day!);
  if (year === undefined && startsOn > endsOn) startsOn = iso(Number(endsOn.slice(0, 4)) - 1, startMonth, day!);
  if (!isIsoDate(startsOn) || !isIsoDate(endsOn) || endsOn < startsOn) return null;
  return { startsOn, endsOn, hours: startsOn === endsOn ? hoursOf(clock(from), clock(until)) : '' };
}

export function cityEvents(page: string, today: string): ListedEvent[] {
  const main = page.indexOf('<main');
  const end = page.indexOf('</main', Math.max(main, 0));
  const html = page.slice(Math.max(main, 0), end === -1 ? undefined : end);
  const links = [...html.matchAll(CITY_LINK)];
  const found = new Map<string, ListedEvent>();
  links.forEach((match, index) => {
    const [whole, link, key] = match;
    const name = words(match[3]!);
    if (name === '' || found.has(key!)) return;
    const item = html.slice(match.index + whole.length, links[index + 1]?.index);
    const about = item.search(/<p[\s>]/i);
    const facts = item.slice(0, about === -1 ? undefined : about);
    const venue = /<a\b[^>]*\bhref=["'][^"']*\/venue\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/i.exec(facts);
    const text = words(venue === null ? facts : facts.slice(venue.index + venue[0].length));
    const dates = listedDates(text, today);
    if (dates === null) return;
    const before = text.slice(0, LISTED.exec(text)!.index).replace(/^[|\s]+|[|\s]+$/g, '');
    const kinds = [...item.matchAll(/\/events\/category\/((?:[\w-]+\/)+)/g)].flatMap((category) => category[1]!.replace(/page\/\d+\/$/, '').split('/').filter((part) => part !== ''));
    found.set(key!, {
      key: key!,
      name,
      place: venue === null ? '' : words(venue[1]!),
      cost: /^(?:free|\$)/i.test(before) ? before.replace(/ ?[–-] ?/g, ' to ') : '',
      ...dates,
      repeats: /recurring event/i.test(text),
      kinds: [...new Set(kinds)],
      link: link!,
    });
  });
  return [...found.values()];
}

export function parkEvents(page: string): ListedEvent[] {
  const links = [...page.matchAll(PARK_LINK)];
  const found = new Map<string, ListedEvent>();
  links.forEach((match, index) => {
    const [whole, path, key] = match;
    const name = words(match[3]!).replace(/ ?→$/, '');
    if (name === '' || found.has(key!)) return;
    const [text] = words(page.slice(match.index + whole.length, links[index + 1]?.index)).split('(map)') as [string];
    const days = [...text.matchAll(PARK_DATE)].map((date) => iso(Number(date[3]), date[1]!, date[2]!));
    const startsOn = days[0];
    if (startsOn === undefined || !isIsoDate(startsOn)) return;
    const last = days.at(-1)!;
    const endsOn = isIsoDate(last) && last >= startsOn ? last : startsOn;
    const times = [...text.matchAll(new RegExp(TIME, 'gi'))].map((time) => clock(time[0]));
    const address = text.split(PARK_MOMENT).at(-1)!.replace(/^[\s–-]+/, '');
    const [place] = address.split(/ \d{1,5} /) as [string];
    found.set(key!, {
      key: key!,
      name,
      place: place.length <= 80 ? place.trim() : '',
      cost: '',
      startsOn,
      endsOn,
      hours: startsOn === endsOn ? hoursOf(times[0] ?? '', times[1] ?? '') : '',
      repeats: false,
      kinds: [],
      link: `https://www.forestparkforever.org${path}`,
    });
  });
  return [...found.values()];
}
