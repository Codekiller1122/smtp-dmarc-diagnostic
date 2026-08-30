/**
 * Builds and validates all evaluation-case fixtures under fixtures/cases/.
 * Every case is checked two ways: broken-as-authored (the defect must be
 * observable) and solvable (the reference fix must reach all-green).
 * Run: pnpm build:cases
 */
import { join } from 'node:path';
import { buildCase } from './engine.js';
import { casesA } from './case-specs-a.js';
import { casesB } from './case-specs-b.js';
import { runCheckSuite } from '../lab/check-suite.js';

const ROOT = join(process.cwd(), 'fixtures', 'cases');
const specs = [...casesA, ...casesB];

const allProblems: string[] = [];
for (const spec of specs) {
  const problems = await buildCase(ROOT, spec);
  allProblems.push(...problems);
  const broken = await runCheckSuite(join(ROOT, spec.id), { caseId: spec.id });
  const status = problems.length ? 'INVALID' : 'ok';
  console.log(
    `${spec.id.padEnd(26)} ${status.padEnd(8)} defects=[${spec.defects.join(', ')}] ` +
      `broken: spf=${broken.verdict.spf.status} dkim=${broken.verdict.dkim.map(d => d.status).join('/') || '-'} ` +
      `dmarc=${broken.verdict.dmarc.status} failures=[${broken.failures.join(', ')}]`
  );
}

if (allProblems.length) {
  console.error('\nVALIDATION PROBLEMS:');
  for (const p of allProblems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`\nAll ${specs.length} cases valid: broken as authored, solvable via reference fix.`);
