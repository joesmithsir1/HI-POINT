import { buildSite } from './build-site';
import { ensureLocalSecrets } from './local-secrets';
import { runTool, runToolAttached } from './tools';

if (ensureLocalSecrets()) console.log('Made the local AI key secret in .dev.vars.');
const built = buildSite();
if (!built.ok) {
  console.log(built.output.trim());
  process.exit(1);
}
const migrated = runTool('wrangler', ['d1', 'migrations', 'apply', 'DB', '--local']);
if (!migrated.ok) {
  console.log(migrated.output.trim());
  process.exit(1);
}
process.exit(runToolAttached('wrangler', ['dev']));
