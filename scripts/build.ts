import { buildSite } from './build-site';

const result = buildSite();
if (!result.ok) console.log(result.output.trim());
else console.log('Built into dist');
process.exit(result.ok ? 0 : 1);
