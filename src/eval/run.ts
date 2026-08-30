/**
 * Eval runner: executes an arm (oracle | baseline | agent) over the case set,
 * scores every run, and writes trajectories + summary under runs/<runId>/.
 *
 *   pnpm eval --arm baseline --trials 3
 *   pnpm eval --arm agent --cases c01-selector-typo,c11-forwarder-trap
 *
 * oracle is a harness self-test: it plays back the reference answer and must
 * score perfectly — proving the scorer and resolution checks before any tokens
 * are spent.
 */
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

try {
  process.loadEnvFile(); // .env: ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_TOKEN
} catch {
  // no .env — rely on the ambient environment
}
import { materializeCase, type EvidenceMode } from './evidence.js';
import { scoreRun, type CaseScore } from './scorer.js';
import { loadZone } from '../lab/zone.js';
import { runCheckSuite } from '../lab/check-suite.js';
import { writeReport } from './report.js';

export interface ArmContext {
  caseId: string;
  caseDir: string;
  workDir: string;
  stateDir: string;
  evidenceDir: string;
  model: string;
  trajectoryPath: string;
}

export interface ArmResult {
  codes: string[];
  mutations: number;
  summary: string;
  actionLog?: { detail: string; ok: boolean }[];
  customerReport?: string;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
  turns?: number;
}

type ArmFn = (ctx: ArmContext) => Promise<ArmResult>;

const { values: args } = parseArgs({
  options: {
    arm: { type: 'string' },
    cases: { type: 'string', default: 'all' },
    trials: { type: 'string', default: '1' },
    'run-id': { type: 'string' },
    model: { type: 'string', default: 'claude-sonnet-5' },
    evidence: { type: 'string', default: 'full' },
  },
});

const CASES_ROOT = join(process.cwd(), 'fixtures', 'cases');
const TAXONOMY = join(process.cwd(), 'docs', 'defect-taxonomy.md');

const oracleArm: ArmFn = async ctx => {
  const answer = JSON.parse(readFileSync(join(ctx.caseDir, 'answer.json'), 'utf8'));
  const originalZone = JSON.stringify(loadZone(join(ctx.caseDir, 'zone.json'), ctx.caseDir));
  const originalScenario = readFileSync(join(ctx.caseDir, 'scenario.json'), 'utf8');
  const fixedZone = JSON.stringify(loadZone(join(ctx.caseDir, 'expected', 'fixed-zone.json'), ctx.caseDir));
  const fixedScenario = readFileSync(join(ctx.caseDir, 'expected', 'fixed-scenario.json'), 'utf8');

  const changed = fixedZone !== originalZone || fixedScenario !== originalScenario;
  writeFileSync(join(ctx.stateDir, 'zone.json'), JSON.stringify(JSON.parse(fixedZone), null, 2) + '\n');
  writeFileSync(join(ctx.stateDir, 'scenario.json'), fixedScenario);
  return {
    codes: answer.defects,
    mutations: changed ? 1 : 0,
    summary: 'oracle playback of the reference answer',
  };
};

async function loadArm(name: string): Promise<ArmFn> {
  if (name === 'oracle') return oracleArm;
  if (name === 'baseline') return (await import('../arms/baseline.js')).baselineArm;
  if (name === 'agent') return (await import('../arms/agent.js')).agentArm;
  throw new Error(`unknown arm: ${name}`);
}

const armName = args.arm ?? 'oracle';
const trials = Number(args.trials);
const model = args.model!;
const runId = args['run-id'] ?? `${armName}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
const caseIds =
  args.cases === 'all'
    ? readdirSync(CASES_ROOT).filter(d => /^c\d\d-/.test(d)).sort()
    : args.cases!.split(',').map(s => s.trim());

const arm = await loadArm(armName);
const runDir = join(process.cwd(), 'runs', runId);
mkdirSync(runDir, { recursive: true });

const scores: (CaseScore & { trial: number; costUsd?: number; wallMs: number; turns?: number })[] = [];

for (const caseId of caseIds) {
  const caseDir = join(CASES_ROOT, caseId);
  for (let trial = 1; trial <= trials; trial++) {
    const workDir = join(runDir, caseId, `t${trial}`);
    rmSync(workDir, { recursive: true, force: true });
    mkdirSync(workDir, { recursive: true });
    materializeCase(caseDir, workDir, TAXONOMY, args.evidence as EvidenceMode);

    const ctx: ArmContext = {
      caseId,
      caseDir,
      workDir,
      stateDir: join(workDir, 'state'),
      evidenceDir: join(workDir, 'evidence'),
      model,
      trajectoryPath: join(workDir, 'trajectory.jsonl'),
    };

    const before = await runCheckSuite(ctx.stateDir, { caseId });

    const started = Date.now();
    let result: ArmResult;
    try {
      result = await arm(ctx);
    } catch (err) {
      result = { codes: [], mutations: 0, summary: `ARM ERROR: ${(err as Error).message}` };
    }
    const wallMs = Date.now() - started;

    const score = await scoreRun(caseDir, ctx.stateDir, result.codes, result.mutations);
    try {
      await writeReport(workDir, {
        caseId,
        arm: armName,
        model,
        summary: result.summary,
        customerReport: result.customerReport,
        defects: result.codes,
        actionLog: result.actionLog ?? [],
        before,
      });
    } catch (err) {
      console.warn(`report generation failed for ${caseId} t${trial}: ${(err as Error).message}`);
    }
    const record = { ...score, trial, costUsd: result.costUsd, wallMs, turns: result.turns };
    scores.push(record);
    writeFileSync(
      join(workDir, 'score.json'),
      JSON.stringify({ ...record, armSummary: result.summary }, null, 2) + '\n'
    );
    console.log(
      `${caseId} t${trial}  F1=${score.f1.toFixed(2)} resolved=${score.resolved ? 'YES' : 'no '} ` +
        `pred=[${score.predicted.join(',')}] gold=[${score.gold.join(',')}] ${result.costUsd ? `$${result.costUsd.toFixed(3)}` : ''} ${(wallMs / 1000).toFixed(0)}s`
    );
  }
}

// ---- aggregate ----
const tp = scores.reduce((s, r) => s + r.tp, 0);
const fp = scores.reduce((s, r) => s + r.fp, 0);
const fn = scores.reduce((s, r) => s + r.fn, 0);
const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
const microF1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
const resolvedRate = scores.filter(s => s.resolved).length / scores.length;
const totalCost = scores.reduce((s, r) => s + (r.costUsd ?? 0), 0);
const totalWallMs = scores.reduce((s, r) => s + r.wallMs, 0);

const summary = {
  runId,
  arm: armName,
  model,
  trials,
  evidence: args.evidence,
  cases: caseIds,
  microPrecision: precision,
  microRecall: recall,
  microF1,
  resolvedRate,
  totalCostUsd: totalCost,
  totalWallMs,
  scores,
};
writeFileSync(join(runDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');

console.log(
  `\n[${armName}] micro-P=${precision.toFixed(3)} micro-R=${recall.toFixed(3)} micro-F1=${microF1.toFixed(3)} ` +
    `resolved=${(resolvedRate * 100).toFixed(0)}% cost=$${totalCost.toFixed(2)} wall=${(totalWallMs / 1000).toFixed(0)}s`
);
console.log(`summary: runs/${runId}/summary.json`);
