/**
 * LIVE MODE (bonus, diagnosis-only): point the same diagnostic agent at a real
 * domain's public DNS. No fixtures, no sandbox edits — the agent investigates
 * live records (and, if provided, a real "show original" message sample and
 * DMARC XMLs), then produces an advisory report. It cannot change real DNS, so
 * every fix is a precise recommendation instead of an applied action.
 *
 *   pnpm doctor dovercrest.com
 *   pnpm doctor yourdomain.com --headers sample.eml --ticket complaint.md
 *
 * Every DNS answer observed is logged to dns-log.json — the evidence of record
 * for a diagnosis of mutable live data.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { query, tool, createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk';
import { authenticate } from 'mailauth';
import { createLiveResolver, type LiveQueryLogEntry } from './live-resolver.js';

try {
  process.loadEnvFile();
} catch {
  // ambient env
}

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    headers: { type: 'string' },
    ticket: { type: 'string' },
    model: { type: 'string', default: 'claude-sonnet-5' },
  },
});
const domain = positionals[0]?.toLowerCase();
if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
  console.error('usage: pnpm doctor <domain> [--headers sample.eml] [--ticket complaint.md] [--model ...]');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const runDir = join(process.cwd(), 'runs', `live-${domain.replace(/\./g, '-')}-${stamp}`);
mkdirSync(join(runDir, 'evidence'), { recursive: true });
writeFileSync(
  join(runDir, 'evidence', 'defect-taxonomy.md'),
  readFileSync(join(process.cwd(), 'docs', 'defect-taxonomy.md'), 'utf8')
);

const ticket = args.ticket
  ? readFileSync(args.ticket, 'utf8')
  : `# Live check requested\n\nThe owner of ${domain} wants a deliverability posture check: are SPF, DKIM, DMARC and bulk-sender requirements configured so mail from ${domain} authenticates and survives strict receivers?\n`;
writeFileSync(join(runDir, 'ticket.md'), ticket);

const sample = args.headers ? readFileSync(args.headers, 'utf8') : null;
if (sample) writeFileSync(join(runDir, 'headers.txt'), sample);

const dnsLog: LiveQueryLogEntry[] = [];
const resolver = createLiveResolver(dnsLog);
const trajectoryPath = join(runDir, 'trajectory.jsonl');

const COMMON_SELECTORS = [
  'default', 'google', 'selector1', 'selector2', 'k1', 'k2', 'k3', 's1', 's2', 'smtp',
  'mail', 'dkim', 'mx', 'zoho', 'pm', 'mandrill', 'everlytickey1', 'krs', 'api', 'em',
];

const SYSTEM_PROMPT = `You are Deliverability Doctor in LIVE ADVISORY MODE: you diagnose a real domain's email-authentication posture from its live, public DNS${sample ? ' plus a real received-message sample the owner provided' : ''}.

You CANNOT change anything — real DNS is not yours to edit. Every fix must be a precise, copy-pasteable recommendation (exact record name, type, and value where derivable; otherwise the exact step the owner takes at their ESP).

Method:
1. Query the live records: apex TXT (SPF), _dmarc.<domain> TXT, MX; walk the full SPF include chain and count lookups against the RFC 7208 limit of 10; probe common DKIM selector names (<selector>._domainkey.<domain>) to discover published keys.${sample ? '\n2. Run authenticate_sample to re-verify the provided real message against live DNS — its DKIM signature names the actual selector in use.' : ''}
${sample ? '3' : '2'}. Diagnose using evidence/defect-taxonomy.md codes where they fit (use NONE if the posture is healthy) — but assess only what DNS${sample ? ' and the sample' : ''} can show: you cannot see the sending pipeline, so say so where it limits certainty.
${sample ? '4' : '3'}. Finish with submit_diagnosis exactly once: defects, a plain-language summary the domain owner can act on, per-defect evidence, and the full customer report with your recommendations.

Rules: cite the actual records you observed; never invent selector names you did not query; distinguish "absent" from "could not determine"; flag uncertainty honestly.`;

let submitted: { defects: string[]; summary: string; customerReport?: string } | null = null;

const liveServer = createSdkMcpServer({
  name: 'live',
  version: '1.0.0',
  tools: [
    tool(
      'dns_query',
      'Query live public DNS (types: TXT, A, AAAA, MX, CNAME). Every answer is logged for the audit trail.',
      { name: z.string(), type: z.enum(['TXT', 'A', 'AAAA', 'MX', 'CNAME']) },
      async ({ name, type }) => {
        try {
          const result = await resolver(name, type);
          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        } catch (err) {
          return {
            content: [{ type: 'text', text: `DNS: ${(err as { code?: string }).code ?? 'error'} for ${type} ${name}` }],
          };
        }
      }
    ),
    tool(
      'probe_dkim_selectors',
      `Probe a list of DKIM selector names at <selector>._domainkey.${domain} in one call. Suggested common list: ${COMMON_SELECTORS.join(', ')}.`,
      { selectors: z.array(z.string()).max(40) },
      async ({ selectors }) => {
        const found: Record<string, unknown> = {};
        for (const s of selectors) {
          try {
            found[s] = await resolver(`${s}._domainkey.${domain}`, 'TXT');
          } catch {
            // absent — omit
          }
        }
        return { content: [{ type: 'text', text: JSON.stringify(found) }] };
      }
    ),
    ...(sample
      ? [
          tool(
            'authenticate_sample',
            'Re-verify the provided real message sample against live DNS with a real SPF/DKIM/DMARC implementation (mailauth); client IP and MAIL FROM are taken from its Received headers.',
            {},
            async () => {
              const res = await authenticate(sample, {
                trustReceived: true,
                resolver,
                disableArc: true,
                disableBimi: true,
              });
              return { content: [{ type: 'text', text: res.headers }] };
            }
          ),
        ]
      : []),
    tool(
      'submit_diagnosis',
      'Submit the final advisory diagnosis. Call exactly once.',
      {
        defects: z.array(z.string()),
        summary: z.string(),
        evidence: z.array(z.string()),
        customerReport: z
          .string()
          .describe('Full advisory report in markdown: findings with observed records, exact recommended record changes, and what could not be assessed from outside.'),
      },
      async ({ defects, summary, customerReport }) => {
        submitted = { defects, summary, customerReport };
        return { content: [{ type: 'text', text: 'Diagnosis recorded.' }] };
      }
    ),
  ],
});

console.log(`Live diagnosis of ${domain} — advisory only, DNS answers logged to dns-log.json`);
let costUsd = 0;
for await (const message of query({
  prompt: `Diagnose the live email-authentication posture of ${domain}. The owner's request is in ticket.md${sample ? '; a real received message sample is in headers.txt' : ''}. The defect taxonomy is in evidence/defect-taxonomy.md.`,
  options: {
    model: args.model,
    cwd: runDir,
    maxTurns: 40,
    systemPrompt: SYSTEM_PROMPT,
    allowedTools: ['Read', 'Grep', 'Glob'],
    disallowedTools: ['Write', 'Edit', 'Bash', 'WebSearch', 'WebFetch', 'Task', 'NotebookEdit', 'TodoWrite'],
    mcpServers: { live: liveServer },
    settingSources: [],
    permissionMode: 'bypassPermissions',
  },
})) {
  appendFileSync(trajectoryPath, JSON.stringify(message) + '\n');
  if (message.type === 'result') costUsd = (message as { total_cost_usd?: number }).total_cost_usd ?? 0;
}

writeFileSync(join(runDir, 'dns-log.json'), JSON.stringify(dnsLog, null, 2) + '\n');

const final = submitted as { defects: string[]; summary: string; customerReport?: string } | null;
const report = `# Live deliverability diagnosis — ${domain}

*Advisory mode: diagnosed from live public DNS${sample ? ' and a real received-message sample' : ''} on ${new Date().toUTCString()}. Nothing was modified; every recommendation requires the domain owner (a human) to review and apply. All ${dnsLog.length} DNS answers observed are preserved in dns-log.json.*

${(final?.customerReport ?? final?.summary ?? '_no diagnosis submitted_').replace(/^(#{1,2}) /gm, '### ')}

**Defect codes:** ${final?.defects?.map(d => `\`${d}\``).join(', ') || '_none_'}
`;
writeFileSync(join(runDir, 'report-live.md'), report);
console.log(`defects: [${final?.defects?.join(', ') ?? ''}] cost: $${costUsd.toFixed(3)}`);
console.log(`report: ${join(runDir, 'report-live.md')}`);
