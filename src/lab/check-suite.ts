import { resolve as resolvePath } from 'node:path';
import { loadZone, createResolver } from './zone.js';
import { composeMessage } from './compose.js';
import { authenticateMessage } from './authenticate.js';
import { checkProviderRules, checkZone } from './provider-rules.js';
import { loadScenario } from './case-files.js';
import type { CheckSuiteResult } from './types.js';

export interface CheckSuiteOptions {
  /** Zone file to audit (default zone.json) — the agent re-checks its working copy. */
  zoneFile?: string;
  /** Scenario file (default scenario.json) — the agent may fix sending config too. */
  scenarioFile?: string;
  caseId?: string;
}

/**
 * The full deliverability audit for one case: compose the message the sender's
 * pipeline would produce, authenticate it as the receiving MTA would (SPF, DKIM,
 * DMARC against the zone), then apply provider bulk-sender rules and zone lints.
 */
export async function runCheckSuite(caseDir: string, opts: CheckSuiteOptions = {}): Promise<CheckSuiteResult> {
  const zone = loadZone(resolvePath(caseDir, opts.zoneFile ?? 'zone.json'), caseDir);
  const scenario = loadScenario(caseDir, opts.scenarioFile ?? 'scenario.json');
  const resolver = createResolver(zone);

  const message = await composeMessage(scenario, opts.caseId ?? 'check');
  const verdict = await authenticateMessage(message, scenario, resolver);
  const providerRules = checkProviderRules(message, scenario, verdict);
  const zoneChecks = checkZone(zone, scenario);

  const failures: string[] = [];
  if (verdict.dmarc.status !== 'pass') failures.push(`dmarc=${verdict.dmarc.status}`);
  if (['permerror', 'temperror'].includes(verdict.spf.status)) failures.push(`spf=${verdict.spf.status}`);
  for (const f of [...providerRules, ...zoneChecks]) {
    if (!f.ok) failures.push(f.rule);
  }

  return {
    verdict,
    providerRules,
    zoneChecks,
    allGreen: failures.length === 0,
    failures,
  };
}
