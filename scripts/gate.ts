import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildSite } from './build-site';
import { ROOT, runTool, type ToolResult } from './tools';

interface Step {
  name: string;
  run: () => ToolResult;
  summary: () => string;
}

const RESULTS = join(ROOT, '.tmp', 'test-results.json');
const SITE_TEST = 'test/real-worker.test.ts';
const runTests = (...files: string[]): ToolResult => runTool('vitest', ['run', ...files, '--reporter=dot', '--reporter=json', '--silent=passed-only', `--outputFile.json=${RESULTS}`]);

function all(runs: Array<() => ToolResult>): ToolResult {
  for (const run of runs) {
    const result = run();
    if (!result.ok) return result;
  }
  return { ok: true, stdout: '', output: '' };
}

function kilobytes(directory: string, extension: string): string {
  let bytes = 0;
  for (const name of readdirSync(directory)) {
    if (name.endsWith(extension)) bytes += statSync(join(directory, name)).size;
  }
  return `${(bytes / 1024).toFixed(1)} kB`;
}

function testSummary(): string {
  const results = JSON.parse(readFileSync(RESULTS, 'utf8')) as { numPassedTests: number; numTotalTests: number; numTotalTestSuites: number; testResults: unknown[] };
  return `${results.numPassedTests} of ${results.numTotalTests} tests in ${results.testResults.length} ${results.testResults.length === 1 ? 'file' : 'files'}`;
}

const steps: Step[] = [
  {
    name: 'Types',
    run: () => all(['tsconfig.worker.json', 'tsconfig.web.json', 'tsconfig.node.json'].map((project) => () => runTool('tsc', ['-p', project]))),
    summary: () => 'Worker, pages, scripts and tests',
  },
  {
    name: 'Build',
    run: buildSite,
    summary: () =>
      `site script ${kilobytes(join(ROOT, 'dist', 'assets'), '.js')}, sign-in script ${kilobytes(join(ROOT, 'dist', 'sign-in', 'assets'), '.js')}`,
  },
  {
    name: 'Tests',
    run: () => runTests('--exclude', SITE_TEST),
    summary: testSummary,
  },
  {
    name: 'Site',
    run: () => runTests(SITE_TEST),
    summary: testSummary,
  },
];

mkdirSync(join(ROOT, '.tmp'), { recursive: true });
for (const step of steps) {
  const result = step.run();
  if (!result.ok) {
    console.log(result.output.trim());
    console.log(`\nGATE FAILED at ${step.name}. Do not commit.`);
    process.exit(1);
  }
  console.log(`${step.name.padEnd(6)} passed  ${step.summary()}`);
}
console.log('GATE PASSED');
