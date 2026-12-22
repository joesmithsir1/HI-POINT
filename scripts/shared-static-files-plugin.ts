import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const FILES = ['theme-boot.js', 'favicon.svg', 'app.webmanifest', 'app-icon-192.png', 'app-icon-512.png'];

export function sharedStaticFiles(base: string): Plugin {
  return {
    name: 'shared-static-files',
    generateBundle() {
      for (const fileName of FILES) {
        const source = readFileSync(join(import.meta.dirname, '..', 'web', 'shared', fileName));
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
    transformIndexHtml() {
      return [
        { tag: 'script', attrs: { src: `${base}theme-boot.js` }, injectTo: 'head-prepend' },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'manifest', href: '/sign-in/app.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/sign-in/app-icon-192.png' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'theme-color', content: '#000000' }, injectTo: 'head' },
      ];
    },
  };
}
