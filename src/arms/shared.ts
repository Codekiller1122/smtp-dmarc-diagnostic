import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Action } from '../eval/actions.js';

/** Documentation of the remediation vocabulary, given verbatim to BOTH arms. */
export const ACTION_DOCS = `
Available remediation actions (these are the ONLY ways state can change):
- {"action":"set_txt","name":"<dns name>","values":["<txt record>", ...]} — replace the full TXT record set at a DNS name (empty values deletes the name).
- {"action":"enable_dkim_signing","domain":"<d>","selector":"<s>"} — have the sending service generate a fresh DKIM keypair, start signing with d=<d> s=<s>, and publish the public key at <s>._domainkey.<d>.
- {"action":"publish_pipeline_dkim_key","domain":"<d>","selector":"<s>"} — publish (or re-publish) the public key matching the key the pipeline CURRENTLY signs with for that domain/selector. Use when DNS is stale after a key rotation.
- {"action":"add_message_headers","headers":{"Header-Name":"value",...}} — add headers to outgoing messages (e.g. List-Unsubscribe).
- {"action":"remove_post_sign_append"} — reconfigure the gateway so any body footer is added BEFORE DKIM signing instead of after.
- {"action":"set_mail_from","address":"<addr>"} — change the envelope MAIL FROM (return-path).
- {"action":"no_changes","reason":"<why>"} — explicit statement that the correct resolution is to change nothing.

Only propose actions that fix a diagnosed defect. Unnecessary changes to a
healthy configuration count against you.
`.trim();

export const OUTPUT_CONTRACT = `
Report your result as a JSON object with exactly these fields:
{
  "defects": ["<CODE>", ...],        // codes from the defect taxonomy; ["NONE"] if nothing is broken
  "summary": "<2-4 sentence root-cause explanation a customer could act on>",
  "actions": [ <remediation actions from the vocabulary above, in order> ]
}
`.trim();

/** Concatenates the evidence pack the customer handed over. */
export function buildEvidenceBundle(evidenceDir: string): string {
  const read = (f: string) => readFileSync(join(evidenceDir, f), 'utf8');
  const has = (f: string) => existsSync(join(evidenceDir, f));
  const reportFiles = readdirSync(join(evidenceDir, 'dmarc-reports'));
  const reports = reportFiles.length
    ? reportFiles.map(f => `--- dmarc-reports/${f} ---\n${read(join('dmarc-reports', f))}`).join('\n')
    : '(the customer has no DMARC aggregate reports to provide)';
  return [
    `=== TICKET (the customer's complaint) ===\n${read('ticket.md')}`,
    `=== DNS ZONE EXPORT (dns-zone.json) ===\n${
      has('dns-zone.json') ? read('dns-zone.json') : '(not provided — the customer could not produce a zone export)'
    }`,
    `=== SENDING PIPELINE CONFIG (pipeline.json — as the ESP dashboard shows it; DKIM entries expose the current public key) ===\n${read('pipeline.json')}`,
    `=== A MESSAGE AS RECEIVED (headers.txt — full source from a recipient mailbox) ===\n${
      has('headers.txt') ? read('headers.txt') : '(not provided — the customer could not obtain a received copy)'
    }`,
    `=== DMARC AGGREGATE REPORTS ===\n${reports}`,
    `=== DEFECT TAXONOMY (diagnose using these codes) ===\n${read('defect-taxonomy.md')}`,
  ].join('\n\n');
}

/** Extracts the diagnosis JSON from a model response, tolerating fences/prose. */
export function parseDiagnosis(text: string): { defects: string[]; summary: string; actions: Action[] } {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced?.[1], text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf('{');
    if (start === -1) continue;
    for (let end = c.lastIndexOf('}'); end > start; end = c.lastIndexOf('}', end - 1)) {
      try {
        const obj = JSON.parse(c.slice(start, end + 1));
        if (Array.isArray(obj.defects)) {
          return {
            defects: obj.defects.map(String),
            summary: String(obj.summary ?? ''),
            actions: Array.isArray(obj.actions) ? obj.actions : [],
          };
        }
      } catch {
        // keep scanning
      }
    }
  }
  return { defects: [], summary: 'UNPARSEABLE RESPONSE', actions: [] };
}
