import { join } from 'node:path';
import { defineConfig } from 'vite';
import { sharedStaticFiles } from './scripts/shared-static-files-plugin';

export default defineConfig({
  root: join(import.meta.dirname, 'web/sign-in'),
  base: '/sign-in/',
  plugins: [sharedStaticFiles('/sign-in/')],
  build: {
    outDir: join(import.meta.dirname, 'dist/sign-in'),
    emptyOutDir: true,
    target: 'es2022',
  },
});
