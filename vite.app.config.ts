import { join } from 'node:path';
import { defineConfig } from 'vite';
import { sharedStaticFiles } from './scripts/shared-static-files-plugin';

export default defineConfig({
  root: join(import.meta.dirname, 'web/app'),
  base: '/',
  plugins: [sharedStaticFiles('/')],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    outDir: join(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
  },
});
