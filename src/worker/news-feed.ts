export interface FeedItem {
  title: string;
  url: string;
  publishedAt: number;
  categories: string[];
}

const ITEM = /<item[\s>][\s\S]*?<\/item>/g;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] !== '#') return NAMED[entity.toLowerCase()] ?? whole;
    const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function plain(raw: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw);
  const text = cdata === null ? decode(raw) : cdata[1]!;
  return decode(text.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function fields(block: string, name: string): string[] {
  const pattern = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g');
  return [...block.matchAll(pattern)].map((match) => plain(match[1]!));
}

export function parseFeed(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  for (const [block] of xml.matchAll(ITEM)) {
    const title = fields(block, 'title')[0] ?? '';
    const url = fields(block, 'link')[0] ?? '';
    const published = Date.parse(fields(block, 'pubDate')[0] ?? '');
    if (title === '' || !/^https:\/\/[^\s]+$/.test(url) || Number.isNaN(published)) continue;
    items.push({ title, url, publishedAt: Math.floor(published / 1000), categories: fields(block, 'category') });
  }
  return items;
}
