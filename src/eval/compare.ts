/**
 * Compares two run summaries (typically baseline vs agent) and emits the
 * per-case paired table + aggregate metrics as markdown.
 *
 *   pnpm compare runs/baseline-prereg/summary.json runs/agent-v1/summary.json
 */
import { readFileSync, writeFileSync } from 'node:fs';

interface Score {
  caseId: string;
  trial: number;
  f1: number;
  resolved: boolean;
  costUsd?: number;
  wallMs: number;
}
interface Summary {
  runId: string;
  arm: string;
  model: string;
  trials: number;
  microF1: number;
  microPrecision: number;
  microRecall: number;
  resolvedRate: number;
  totalCostUsd: number;
  totalWallMs: number;
  scores: Score[];
}

const [aPath, bPath, outPath] = process.argv.slice(2);
if (!aPath || !bPath) {
  console.error('usage: pnpm compare <baseline summary.json> <agent summary.json> [out.md]');
  process.exit(1);
}
const A = JSON.parse(readFileSync(aPath, 'utf8')) as Summary; // baseline
const B = JSON.parse(readFileSync(bPath, 'utf8')) as Summary; // agent

const cases = [...new Set(A.scores.map(s => s.caseId))].sort();
const byCase = (s: Summary, c: string) => s.scores.filter(r => r.caseId === c);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const lines: string[] = [];
lines.push(`| Case | ${A.arm} F1 | ${B.arm} F1 | ΔF1 | ${A.arm} resolved | ${B.arm} resolved | Flip |`);
lines.push('|---|---|---|---|---|---|---|');
let flips = { up: 0, down: 0, same: 0 };
for (const c of cases) {
  const a = byCase(A, c);
  const b = byCase(B, c);
  const aF1 = avg(a.map(r => r.f1));
  const bF1 = avg(b.map(r => r.f1));
  const aRes = a.filter(r => r.resolved).length;
  const bRes = b.filter(r => r.resolved).length;
  const aAll = aRes === a.length;
  const bAll = bRes === b.length;
  const flip = !aAll && bAll ? '⬆ fail→pass' : aAll && !bAll ? '⬇ pass→fail' : aAll === bAll ? '—' : '—';
  if (!aAll && bAll) flips.up++;
  else if (aAll && !bAll) flips.down++;
  else flips.same++;
  lines.push(
    `| ${c} | ${aF1.toFixed(2)} | ${bF1.toFixed(2)} | ${(bF1 - aF1) >= 0 ? '+' : ''}${(bF1 - aF1).toFixed(2)} | ${aRes}/${a.length} | ${bRes}/${b.length} | ${flip} |`
  );
}

const perTrial = (s: Summary) => s.scores.length;
const table = `
## ${A.arm} (${A.runId}) vs ${B.arm} (${B.runId}) — model ${B.model}, ${B.trials} trials/case

${lines.join('\n')}

| Metric | ${A.arm} | ${B.arm} | Change |
|---|---|---|---|
| Defect micro-F1 | ${A.microF1.toFixed(3)} | ${B.microF1.toFixed(3)} | ${(B.microF1 - A.microF1 >= 0 ? '+' : '')}${(B.microF1 - A.microF1).toFixed(3)} |
| micro-precision | ${A.microPrecision.toFixed(3)} | ${B.microPrecision.toFixed(3)} | ${(B.microPrecision - A.microPrecision >= 0 ? '+' : '')}${(B.microPrecision - A.microPrecision).toFixed(3)} |
| micro-recall | ${A.microRecall.toFixed(3)} | ${B.microRecall.toFixed(3)} | ${(B.microRecall - A.microRecall >= 0 ? '+' : '')}${(B.microRecall - A.microRecall).toFixed(3)} |
| Resolution rate | ${(A.resolvedRate * 100).toFixed(0)}% | ${(B.resolvedRate * 100).toFixed(0)}% | ${((B.resolvedRate - A.resolvedRate) * 100).toFixed(0)}pp |
| Cost per run | $${(A.totalCostUsd / perTrial(A)).toFixed(3)} | $${(B.totalCostUsd / perTrial(B)).toFixed(3)} | — |
| Wall time per run | ${(A.totalWallMs / perTrial(A) / 1000).toFixed(0)}s | ${(B.totalWallMs / perTrial(B) / 1000).toFixed(0)}s | — |

**Resolution flips (all-trials basis): ${flips.up} fail→pass, ${flips.down} pass→fail, ${flips.same} unchanged.**
`;

if (outPath) writeFileSync(outPath, table.trimStart());
console.log(table);
