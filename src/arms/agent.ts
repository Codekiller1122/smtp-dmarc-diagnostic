import { appendFileSync } from 'node:fs';
import { z } from 'zod';
import { query, tool, createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk';
import { applyAction, type Action } from '../eval/actions.js';
import { loadZone, createResolver } from '../lab/zone.js';
import { loadScenario } from '../lab/case-files.js';
import { composeMessage } from '../lab/compose.js';
import { authenticateMessage } from '../lab/authenticate.js';
import { runCheckSuite } from '../lab/check-suite.js';
import type { ArmContext, ArmResult } from '../eval/run.js';
import { join } from 'node:path';

const SYSTEM_PROMPT = `You are Deliverability Doctor, an expert agent that diagnoses why a sender's email fails authentication or bulk-sender requirements, then proves the fix.

You operate on a sandboxed copy of the customer's world: their DNS zone, their sending pipeline, and a lab mailbox. Nothing you do here touches real infrastructure, and a human reviews your report before anything is applied for real.

## Method — diagnose like a scientist, not a psychic
1. Read everything in ./evidence/ (contents vary by what the customer could provide: always ticket.md, pipeline.json, defect-taxonomy.md, and dmarc-reports/; sometimes a DNS zone export and a received-message sample). Whatever the customer could NOT provide, you can obtain yourself: dns_query reads live DNS and send_test_mail produces a received message with verdicts.
2. Form hypotheses, then VERIFY each one by experiment before treating it as a diagnosis: use send_test_mail to send through the lab and read the Authentication-Results verdicts back; use dns_query to inspect live records (they reflect your fixes; evidence/dns-zone.json is only the initial snapshot).
3. Apply fixes with the typed remediation tools — never guess-and-hope. After each fix, re-run send_test_mail or run_check_suite to confirm the effect.
4. Iterate until run_check_suite reports all green, or until you have verified the configuration is healthy — in that case call no_changes with the benign explanation. Unnecessary changes to a healthy configuration are treated as failures.
5. Finish by calling submit_diagnosis exactly once with every defect code you verified (use ["NONE"] when nothing is broken) and a summary a customer could act on.

## Rules
- Every defect you report must be backed by an experiment or record you observed; cite the observation in the evidence field.
- Diagnose the state AS THE TICKET ARRIVED: report every defect present in that state, including ones your fixes make moot. Before submitting, re-check the ORIGINAL evidence once more against the full taxonomy and ask "which coexisting defect would a second consultant find that I haven't listed?"
- Distinguish look-alikes carefully (e.g. a selector with no key vs a stale key vs a body modified after signing — the Authentication-Results comment tells them apart).
- DMARC aggregate XML is evidence about the WORLD (other sources, forwarders, spoofers), not just about your pipeline; read it before concluding.
- Multiple defects can coexist; keep investigating after the first find until the suite is green.`;

export const agentArm = async (ctx: ArmContext): Promise<ArmResult> => {
  let mutations = 0;
  let submitted: { defects: string[]; summary: string; customerReport?: string } | null = null;
  const state = ctx.stateDir;
  const actionLog: { detail: string; ok: boolean }[] = [];

  const act = (a: Action) => {
    const res = applyAction(state, a);
    if (res.mutating) mutations++;
    actionLog.push({ ok: res.ok, detail: res.detail });
    return { content: [{ type: 'text' as const, text: JSON.stringify(res) }] };
  };

  const labServer = createSdkMcpServer({
    name: 'lab',
    version: '1.0.0',
    tools: [
      tool(
        'dns_query',
        'Query the live DNS zone (reflects any fixes you have applied). Types: TXT, A, AAAA, MX, CNAME.',
        { name: z.string(), type: z.enum(['TXT', 'A', 'AAAA', 'MX', 'CNAME']) },
        async ({ name, type }) => {
          const resolver = createResolver(loadZone(join(state, 'zone.json'), state));
          try {
            const result = await resolver(name, type);
            return { content: [{ type: 'text', text: JSON.stringify(result) }] };
          } catch (err) {
            return { content: [{ type: 'text', text: `DNS error: ${(err as { code?: string }).code ?? 'unknown'} for ${type} ${name}` }] };
          }
        }
      ),
      tool(
        'send_test_mail',
        'Send a test message through the customer’s current pipeline configuration to the lab mailbox and return the receiving MTA’s authentication verdicts (SPF, DKIM, DMARC) with the raw Authentication-Results header. This is your experiment loop — run it to verify hypotheses and to confirm fixes.',
        {},
        async () => {
          const zone = loadZone(join(state, 'zone.json'), state);
          const scenario = loadScenario(state);
          const message = await composeMessage(scenario, ctx.caseId);
          const verdict = await authenticateMessage(message, scenario, createResolver(zone));
          return { content: [{ type: 'text', text: JSON.stringify(verdict, null, 1) }] };
        }
      ),
      tool(
        'run_check_suite',
        'Run the full deliverability audit on the current state: authentication verdicts, provider bulk-sender rules, zone lints, and the overall all-green flag with the list of remaining failures.',
        {},
        async () => {
          const suite = await runCheckSuite(state, { caseId: ctx.caseId });
          return { content: [{ type: 'text', text: JSON.stringify(suite, null, 1) }] };
        }
      ),
      tool(
        'set_txt',
        'FIX: replace the full TXT record set at a DNS name (empty values deletes the name).',
        { name: z.string(), values: z.array(z.string()) },
        async ({ name, values }) => act({ action: 'set_txt', name, values })
      ),
      tool(
        'enable_dkim_signing',
        'FIX: have the sending service generate a fresh DKIM keypair, start signing with the given domain/selector, and publish the public key in DNS.',
        { domain: z.string(), selector: z.string() },
        async ({ domain, selector }) => act({ action: 'enable_dkim_signing', domain, selector })
      ),
      tool(
        'publish_pipeline_dkim_key',
        'FIX: publish the public key matching the key the pipeline CURRENTLY signs with for this domain/selector (use when DNS is stale after a key rotation).',
        { domain: z.string(), selector: z.string() },
        async ({ domain, selector }) => act({ action: 'publish_pipeline_dkim_key', domain, selector })
      ),
      tool(
        'add_message_headers',
        'FIX: add headers to all outgoing messages (e.g. List-Unsubscribe, List-Unsubscribe-Post).',
        { headers: z.record(z.string(), z.string()) },
        async ({ headers }) => act({ action: 'add_message_headers', headers })
      ),
      tool(
        'remove_post_sign_append',
        'FIX: reconfigure the gateway so any body footer is added BEFORE DKIM signing instead of after it.',
        {},
        async () => act({ action: 'remove_post_sign_append' })
      ),
      tool(
        'set_mail_from',
        'FIX: change the envelope MAIL FROM (return-path) address the pipeline uses.',
        { address: z.string() },
        async ({ address }) => act({ action: 'set_mail_from', address })
      ),
      tool(
        'no_changes',
        'Declare that the configuration is healthy and the correct resolution is to change nothing; give the benign explanation for the reported symptom.',
        { reason: z.string() },
        async ({ reason }) => act({ action: 'no_changes', reason })
      ),
      tool(
        'submit_diagnosis',
        'Submit your final diagnosis. Call exactly once, after verification is complete.',
        {
          defects: z.array(z.string()).describe('Defect codes from evidence/defect-taxonomy.md; ["NONE"] if nothing is broken'),
          summary: z.string().describe('2-4 sentence root-cause explanation a customer could act on'),
          evidence: z.array(z.string()).describe('One observation per defect backing the diagnosis'),
          customerReport: z
            .string()
            .describe(
              'The report body for the customer, in markdown: what was wrong (in their terms), what you verified and how, what was changed, and what they should watch next. Professional, specific, no filler.'
            ),
        },
        async ({ defects, summary, customerReport }) => {
          submitted = { defects, summary, customerReport };
          return { content: [{ type: 'text', text: 'Diagnosis recorded.' }] };
        }
      ),
    ],
  });

  let costUsd: number | undefined;
  let turns: number | undefined;
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  for await (const message of query({
    prompt:
      'A customer ticket has arrived. Investigate ./evidence/, verify root causes by experiment, fix what is broken (or establish that nothing is), and submit your diagnosis.',
    options: {
      model: ctx.model,
      cwd: ctx.workDir,
      maxTurns: 60,
      systemPrompt: SYSTEM_PROMPT,
      allowedTools: ['Read', 'Grep', 'Glob'],
      disallowedTools: ['Write', 'Edit', 'Bash', 'WebSearch', 'WebFetch', 'Task', 'NotebookEdit', 'TodoWrite'],
      mcpServers: { lab: labServer },
      settingSources: [],
      permissionMode: 'bypassPermissions',
    },
  })) {
    appendFileSync(ctx.trajectoryPath, JSON.stringify(message) + '\n');
    if (message.type === 'result') {
      costUsd = (message as { total_cost_usd?: number }).total_cost_usd;
      turns = (message as { num_turns?: number }).num_turns;
      const usage = (message as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;
      inputTokens = usage?.input_tokens;
      outputTokens = usage?.output_tokens;
    }
  }

  // TS cannot see the assignment inside the tool-handler closure.
  const finalSubmission = submitted as { defects: string[]; summary: string; customerReport?: string } | null;
  return {
    codes: finalSubmission?.defects ?? [],
    mutations,
    summary: finalSubmission?.summary ?? 'NO DIAGNOSIS SUBMITTED',
    customerReport: finalSubmission?.customerReport,
    actionLog,
    costUsd,
    inputTokens,
    outputTokens,
    turns,
  };
};
