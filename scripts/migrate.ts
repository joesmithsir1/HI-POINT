import { runTool } from './tools';

const remote = process.argv.includes('--remote');
const result = runTool('wrangler', ['d1', 'migrations', 'apply', 'DB', remote ? '--remote' : '--local']);
console.log(result.output.trim());
process.exit(result.ok ? 0 : 1);
