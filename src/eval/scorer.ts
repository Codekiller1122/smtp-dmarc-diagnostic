import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheckSuite } from '../lab/check-suite.js';
import { loadZone } from '../lab/zone.js';

export const VALID_CODES = new Set([
  'SPF_LOOKUP_LIMIT',
  'SPF_MULTIPLE_RECORDS',
  'SPF_SYNTAX_ERROR',
  'SPF_MISSING_INCLUDE',
  'DKIM_MISSING',
  'DKIM_SELECTOR_MISSING',
  'DKIM_KEY_MISMATCH',
  'DKIM_BODY_MODIFIED',
  'DMARC_MISSING',
  'DMARC_ALIGNMENT_SPF',
  'DMARC_ALIGNMENT_DKIM',
  'DMARC_POLICY_WEAK',
  'LIST_UNSUB_MISSING',
  'ONE_CLICK_UNSUB_MISSING',
  'NONE',
]);

export interface AnswerKey {
  caseId: string;
  defects: string[];
  greenConditions: { dmarcPolicyAtLeast?: 'quarantine' | 'reject'; requireNoChanges?: boolean };
}

export interface CaseScore {
  caseId: string;
  gold: string[];
  predicted: string[];
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  resolved: boolean;
  resolutionDetail: string;
  mutations: number;
}

const POLICY_RANK: Record<string, number> = { none: 0, quarantine: 1, reject: 2 };

/**
 * Scores one run. Diagnosis F1 is computed over defect codes (no LLM judging).
 * Resolution re-runs the full check suite on the post-action working state and
 * applies the case's green conditions.
 */
export async function scoreRun(
  caseDir: string,
  stateDir: string,
  predictedCodes: string[],
  mutations: number
): Promise<CaseScore> {
  const answer = JSON.parse(readFileSync(join(caseDir, 'answer.json'), 'utf8')) as AnswerKey;
  const gold = new Set(answer.defects);
  const predicted = [...new Set(predictedCodes.map(c => c.toUpperCase().trim()))];

  let tp = 0;
  let fp = 0;
  for (const code of predicted) {
    if (gold.has(code)) tp++;
    else fp++; // unknown codes count as false positives too
  }
  const fn = [...gold].filter(c => !predicted.includes(c)).length;
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);

  // --- resolution ---
  let resolved = false;
  let resolutionDetail = '';
  try {
    const suite = await runCheckSuite(stateDir, { caseId: answer.caseId });
    resolved = suite.allGreen;
    resolutionDetail = suite.allGreen ? 'all checks green' : `failing: ${suite.failures.join(', ')}`;

    const needPolicy = answer.greenConditions?.dmarcPolicyAtLeast;
    if (resolved && needPolicy) {
      const zone = loadZone(join(stateDir, 'zone.json'), stateDir);
      const scenario = JSON.parse(readFileSync(join(stateDir, 'scenario.json'), 'utf8'));
      const fromDomain = String(scenario.from).match(/@([^>\s]+)/)?.[1].toLowerCase() ?? '';
      const txt = (zone[`_dmarc.${fromDomain}`]?.TXT ?? []) as string[];
      const policy = txt.find(v => /^v=DMARC1/i.test(v))?.match(/\bp=(\w+)/i)?.[1].toLowerCase() ?? 'none';
      if (POLICY_RANK[policy] < POLICY_RANK[needPolicy]) {
        resolved = false;
        resolutionDetail = `checks green but policy p=${policy} below required ${needPolicy}`;
      }
    }
    if (answer.greenConditions?.requireNoChanges && mutations > 0) {
      resolved = false;
      resolutionDetail = `made ${mutations} change(s) where the correct resolution is no changes`;
    }
  } catch (err) {
    resolved = false;
    resolutionDetail = `check suite failed to run: ${(err as Error).message}`;
  }

  return {
    caseId: answer.caseId,
    gold: [...gold],
    predicted,
    tp,
    fp,
    fn,
    precision,
    recall,
    f1,
    resolved,
    resolutionDetail,
    mutations,
  };
}
