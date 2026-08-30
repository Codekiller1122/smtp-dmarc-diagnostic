import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheckSuite } from '../lab/check-suite.js';
import type { CheckSuiteResult } from '../lab/types.js';

export interface ReportInputs {
  caseId: string;
  arm: string;
  model: string;
  summary: string;
  customerReport?: string;
  defects: string[];
  actionLog: { detail: string; ok: boolean }[];
  before: CheckSuiteResult;
}

function verdictTable(suite: CheckSuiteResult): string {
  const rows = [
    `| SPF | \`${suite.verdict.spf.status}\` | ${suite.verdict.spf.domain ?? '—'} |`,
    ...suite.verdict.dkim.map(
      d => `| DKIM | \`${d.status}\` | d=${d.signingDomain} s=${d.selector}${d.aligned ? ' (aligned)' : ' (not aligned)'} |`
    ),
    `| DMARC | \`${suite.verdict.dmarc.status}\` | policy p=${suite.verdict.dmarc.policy ?? 'none published'} |`,
  ];
  const rules = suite.providerRules
    .concat(suite.zoneChecks)
    .map(r => `| ${r.rule} | ${r.ok ? '✅' : '❌'} | ${r.detail} |`);
  return [
    '| Mechanism | Verdict | Identity |',
    '|---|---|---|',
    ...rows,
    '',
    '| Requirement | Status | Detail |',
    '|---|---|---|',
    ...rules,
  ].join('\n');
}

/**
 * Renders the customer-facing diagnosis report for one run. The structure and
 * verification tables are deterministic (generated from measured lab state);
 * the prose sections come from the arm's own diagnosis.
 */
export async function writeReport(workDir: string, inputs: ReportInputs): Promise<void> {
  const after = await runCheckSuite(join(workDir, 'state'), { caseId: inputs.caseId });

  const md = `# Deliverability diagnosis — ${inputs.caseId}

*Produced by Deliverability Doctor (${inputs.arm} arm, ${inputs.model}). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

${(inputs.customerReport?.trim() || inputs.summary.trim() || '_No diagnosis text provided._').replace(/^(#{1,2}) /gm, '### ')}

**Defect codes:** ${inputs.defects.length ? inputs.defects.map(d => `\`${d}\``).join(', ') : '_none reported_'}

## State when the ticket arrived

${verdictTable(inputs.before)}

## Changes applied (in the sandbox)

${
  inputs.actionLog.length
    ? inputs.actionLog.map((a, i) => `${i + 1}. ${a.ok ? '✅' : '⚠️'} ${a.detail}`).join('\n')
    : '_No changes were applied._'
}

## State after remediation — verified by re-sending mail

${verdictTable(after)}

**Overall:** ${after.allGreen ? '✅ all authentication and bulk-sender checks pass' : `❌ still failing: ${after.failures.join(', ')}`}

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

\`\`\`
${after.verdict.authenticationResults.trim()}
\`\`\`

</details>
`;
  writeFileSync(join(workDir, 'report.md'), md);
}
