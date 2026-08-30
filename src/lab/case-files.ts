import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import type { SendScenario } from './types.js';

interface ScenarioFile extends Omit<SendScenario, 'dkim'> {
  dkim?: { domain: string; selector: string; keyFile: string }[];
}

/** Loads scenario.json, resolving DKIM private-key file references. */
export function loadScenario(caseDir: string, scenarioFile = 'scenario.json'): SendScenario {
  const raw = JSON.parse(readFileSync(resolvePath(caseDir, scenarioFile), 'utf8')) as ScenarioFile;
  return {
    ...raw,
    dkim: raw.dkim?.map(d => ({
      domain: d.domain,
      selector: d.selector,
      privateKey: readFileSync(resolvePath(caseDir, d.keyFile), 'utf8'),
    })),
  };
}
