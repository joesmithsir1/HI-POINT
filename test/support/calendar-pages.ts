export interface CityListing {
  slug: string;
  name: string;
  venue?: string;
  cost?: string;
  when: string;
  repeats?: boolean;
  kinds?: string[];
  about?: string;
}

const CITY = 'https://explorestlouis.com';

export function cityPage(listings: CityListing[], next = '/events/category/festivals-special-events/page/2/?hide_subsequent_recurrences=1'): string {
  const items = listings.map(
    ({ slug, name, venue, cost, when, repeats = false, kinds = ['festivals-special-events'], about = 'Held January 1 to March 9. Doors at 6:00 pm.' }) => `
<div class="event-card"><a href="${CITY}/event/${slug}/"><img src="${CITY}/wp-content/uploads/${slug}.jpg" alt="${name.replace(/"/g, '')} on December 1"></a>
<div><h2><a href="${CITY}/event/${slug}/" title="x" rel="bookmark">
  ${name.replace(/&/g, '&#038;').replace(/’/g, '&#8217;')} </a></h2>
<div>${venue === undefined ? '' : `<span><a href="${CITY}/venue/venue-1/">${venue.replace(/&/g, '&amp;')}</a></span>`}
${cost === undefined ? '' : `<span> | ${cost}</span>`}
<div>${when
      .split(' - ')
      .map((part) => `<span class="when">${part}</span>`)
      .join(' - ')}${repeats ? '<span><svg><path d="M1 2"/></svg><span>|</span> Recurring Event </span>' : ''}</div></div>
<div><p>${about}</p><div>${kinds.map((kind) => `<a href="${CITY}/events/category/${kind}/">${kind}</a>`).join('')}</div></div></div></div>`,
  );
  return `<!DOCTYPE html><html><head><title>Events from December 23 – December 26</title></head><body>
<a href="${CITY}/event/monster-jam/"><img alt="Monster Jam"><h3>Monster Jam</h3><span>January 16 - 17</span></a>
<a href="${CITY}/event/winterfest/"><h3>Winterfest</h3><span>November 21 - January 03</span></a><div>Updated December 22</div>
<main id="primary"><h1>Festivals &#038; Special Events</h1><time>12/23/2026</time><h2><time>December 2026</time></h2>${items.join('\n')}
<nav><a href="${CITY}${next}">Next Events</a></nav></main><footer><a href="${CITY}/events/category/music/">Music</a> December 31</footer></body></html>`;
}

export interface ParkListing {
  slug: string;
  name: string;
  date: string;
  from: string;
  to: string;
  lastDate?: string;
  address: string;
  about?: string;
}

const twentyFour = (time: string): string => {
  const [, hour, minute, half] = /^(\d+):(\d+) ([AP])M$/.exec(time)!;
  return `${(Number(hour) % 12) + (half === 'P' ? 12 : 0)}:${minute}`;
};

export function parkPage(listings: ParkListing[]): string {
  const items = listings.map(
    ({ slug, name, date, from, to, lastDate, address, about = 'Reservations opened November 1, 2025 at 9:00 AM.' }) => `
<article><a href="/calendar/${slug}" class="thumb"><div><span>Dec</span><span>31</span></div><img alt=""></a>
<div><h1><a href="/calendar/${slug}">${name.replace(/&/g, '&amp;').replace(/’/g, '&#8217;')}</a></h1>
<ul>${
      lastDate === undefined
        ? `<li><time datetime="x">${date}</time></li><li><span><time>${from}</time> – <time>${to}</time></span><span><time>${twentyFour(from)}</time> – <time>${twentyFour(to)}</time></span></li>`
        : `<li><time>${date}</time> <time>${from}</time> <span>–</span> <time>${lastDate}</time> <time>${to}</time></li>`
    }
<li>${address.replace(/&/g, '&amp;')} <a href="https://maps.google.com?q=1">(map)</a></li></ul>
<div><p>${about}</p></div><a href="/calendar/${slug}">View Event →</a></div></article>`,
  );
  return `<!DOCTYPE html><html><body><nav><a href="/calendar">Calendar</a></nav><main>${items.join('\n')}</main></body></html>`;
}
