import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadZone } from '../lab/zone.js';
import { dkimTxtFromPublicKeyPem } from '../lab/zone.js';

/**
 * Materializes one case into a working directory:
 *   working/evidence/  — what the customer could actually hand over
 *                        (ticket, rendered DNS zone, pipeline view with public
 *                        keys, received sample, DMARC XMLs, defect taxonomy)
 *   working/state/     — the live lab state the tools/actions operate on
 * answer.json and expected/ are withheld — no arm ever sees them.
 */
export function materializeCase(caseDir: string, workDir: string, taxonomyPath: string): void {
  const evidenceDir = join(workDir, 'evidence');
  const stateDir = join(workDir, 'state');
  mkdirSync(join(evidenceDir, 'dmarc-reports'), { recursive: true });
  mkdirSync(join(stateDir, 'keys'), { recursive: true });

  // --- state: rendered zone (pure TXT strings), scenario, keys ---
  const rendered = loadZone(join(caseDir, 'zone.json'), caseDir);
  writeFileSync(join(stateDir, 'zone.json'), JSON.stringify(rendered, null, 2) + '\n');
  cpSync(join(caseDir, 'scenario.json'), join(stateDir, 'scenario.json'));
  cpSync(join(caseDir, 'keys'), join(stateDir, 'keys'), { recursive: true });

  // --- evidence ---
  cpSync(join(caseDir, 'ticket.md'), join(evidenceDir, 'ticket.md'));
  cpSync(join(caseDir, 'headers.txt'), join(evidenceDir, 'headers.txt'));
  for (const f of readdirSync(join(caseDir, 'dmarc-reports'))) {
    cpSync(join(caseDir, 'dmarc-reports', f), join(evidenceDir, 'dmarc-reports', f));
  }
  cpSync(taxonomyPath, join(evidenceDir, 'defect-taxonomy.md'));
  writeFileSync(join(evidenceDir, 'dns-zone.json'), JSON.stringify(rendered, null, 2) + '\n');

  // Pipeline view: the sending configuration as the customer's ESP dashboard
  // shows it — signing entries expose the PUBLIC key (never the private one).
  const scenario = JSON.parse(readFileSync(join(caseDir, 'scenario.json'), 'utf8'));
  const pipeline = {
    ...scenario,
    dkim: (scenario.dkim ?? []).map((d: { domain: string; selector: string; keyFile: string }) => ({
      domain: d.domain,
      selector: d.selector,
      currentPublicKeyTxt: dkimTxtFromPublicKeyPem(
        readFileSync(join(caseDir, d.keyFile.replace(/private\.pem$/, 'public.pem')), 'utf8')
      ),
    })),
  };
  writeFileSync(join(evidenceDir, 'pipeline.json'), JSON.stringify(pipeline, null, 2) + '\n');
}
