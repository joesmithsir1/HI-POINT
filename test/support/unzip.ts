import { crc32 } from 'node:zlib';

export function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  if (view.getUint32(end, true) !== 0x06054b50) throw new Error('The end of the zip is missing.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('A zip directory entry is missing.');
    if (view.getUint16(at + 10, true) !== 0) throw new Error('A zip entry is compressed.');
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`The zip entry ${name} does not start where the directory says.`);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (crc32(data) !== view.getUint32(at + 16, true)) throw new Error(`The zip entry ${name} does not match its checksum.`);
    files.set(name, data);
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

export function xmlProblem(xml: string): string | null {
  const open: string[] = [];
  let at = xml.startsWith('<?xml') ? xml.indexOf('?>') + 2 : 0;
  while (at < xml.length) {
    const start = xml.indexOf('<', at);
    const text = xml.slice(at, start === -1 ? xml.length : start);
    if (/[<>]/.test(text) || /&(?!(amp|lt|gt|quot|apos);)/.test(text) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return `Text that is not allowed: ${text.slice(0, 40)}`;
    if (start === -1) break;
    const close = xml.indexOf('>', start);
    if (close === -1) return 'A tag is not closed.';
    const tag = xml.slice(start + 1, close);
    if (tag.includes('<')) return `A tag holds another tag: ${tag.slice(0, 40)}`;
    if (/&(?!(amp|lt|gt|quot|apos);)/.test(tag)) return `An attribute holds a bare ampersand: ${tag.slice(0, 40)}`;
    const name = /^\/?([A-Za-z_][\w:.-]*)/.exec(tag)?.[1];
    if (name === undefined) return `A tag has no name: ${tag.slice(0, 40)}`;
    if (tag.startsWith('/')) {
      if (open.pop() !== name) return `A closing tag does not match: ${name}`;
    } else if (!tag.endsWith('/')) {
      open.push(name);
    }
    at = close + 1;
  }
  return open.length === 0 ? null : `Tags left open: ${open.join(', ')}`;
}
