/**
 * Copies a run's canonical artifacts from runs/<runId>/ (gitignored scratch)
 * into results/<runId>/ (committed evidence): summary, per-trial scores,
 * customer reports, and trajectories both as raw JSONL and rendered HTML.
 *
 *   pnpm export-results baseline-v3
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const runId = process.argv[2];
if (!runId) {
  console.error('usage: pnpm export-results <runId>');
  process.exit(1);
}
const src = join(process.cwd(), 'runs', runId);
const dst = join(process.cwd(), 'results', runId);
if (!existsSync(join(src, 'summary.json'))) {
  console.error(`no summary.json under ${src}`);
  process.exit(1);
}

mkdirSync(dst, { recursive: true });
cpSync(join(src, 'summary.json'), join(dst, 'summary.json'));

let copied = 0;
for (const caseId of readdirSync(src)) {
  const caseDir = join(src, caseId);
  if (!existsSync(join(caseDir, 't1'))) continue;
  for (const trial of readdirSync(caseDir)) {
    const tDir = join(caseDir, trial);
    const out = join(dst, caseId, trial);
    mkdirSync(out, { recursive: true });
    for (const f of ['score.json', 'report.md', 'trajectory.jsonl']) {
      if (existsSync(join(tDir, f))) cpSync(join(tDir, f), join(out, f));
    }
    if (existsSync(join(tDir, 'trajectory.jsonl'))) {
      execFileSync(process.execPath, [
        join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        join(process.cwd(), 'src', 'eval', 'render-trajectory.ts'),
        join(out, 'trajectory.jsonl'),
        join(out, 'trajectory.html'),
      ]);
    }
    copied++;
  }
}
console.log(`exported ${copied} trials -> results/${runId}/`);
