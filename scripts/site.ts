import { runTool, runToolAttached } from './tools';

for (const config of ['vite.app.config.ts', 'vite.sign-in.config.ts']) {
  const built = runTool('vite', ['build', '--config', config]);
  if (!built.ok) {
    console.log(built.output.trim());
    process.exit(1);
  }
}
const migrated = runTool('wrangler', ['d1', 'migrations', 'apply', 'DB', '--local']);
if (!migrated.ok) {
  console.log(migrated.output.trim());
  process.exit(1);
}
process.exit(runToolAttached('wrangler', ['dev']));
