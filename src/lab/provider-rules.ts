import type { SendScenario, AuthVerdict, RuleFinding, ZoneFile } from './types.js';
import { fromDomain } from './compose.js';

/**
 * Deterministic checks derived from the Google/Yahoo bulk-sender requirements
 * (support.google.com/a/answer/14229414) plus zone hygiene lints.
 * Only rules that are mechanically checkable from headers + zone are included;
 * reputation/content factors (spam-rate, engagement) are out of scope by design.
 */

function headerValue(message: string, name: string): string | null {
  const headerBlock = message.split(/\r?\n\r?\n/)[0];
  const re = new RegExp(`^${name}:[ \\t]*(.*(?:\\r?\\n[ \\t].*)*)`, 'im');
  const m = headerBlock.match(re);
  return m ? m[1].replace(/\r?\n[ \t]+/g, ' ').trim() : null;
}

export function checkProviderRules(
  message: string,
  scenario: SendScenario,
  verdict: AuthVerdict
): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const domain = fromDomain(scenario);

  const anyAlignedPass =
    (verdict.spf.status === 'pass' && verdict.dmarc.alignedSpf) ||
    verdict.dkim.some(d => d.status === 'pass' && d.aligned);
  findings.push({
    rule: 'AUTH_ALIGNED_PASS',
    ok: verdict.dmarc.status === 'pass' || anyAlignedPass,
    detail: anyAlignedPass
      ? `at least one aligned mechanism passes for ${domain}`
      : `neither SPF nor DKIM passes in alignment with the From domain ${domain} (dmarc=${verdict.dmarc.status})`,
  });

  findings.push({
    rule: 'DMARC_RECORD_PRESENT',
    ok: !['none', 'permerror'].includes(verdict.dmarc.status) || verdict.dmarc.policy !== null,
    detail:
      verdict.dmarc.policy !== null
        ? `DMARC policy found (p=${verdict.dmarc.policy})`
        : `no valid DMARC record found for ${domain} (required for bulk senders since Feb 2024)`,
  });

  if (scenario.bulk) {
    const listUnsub = headerValue(message, 'List-Unsubscribe');
    const listUnsubOk =
      listUnsub !== null && (/^<(mailto:|https:)/i.test(listUnsub) || /<https:[^>]+>/i.test(listUnsub) || /<mailto:[^>]+>/i.test(listUnsub));
    findings.push({
      rule: 'LIST_UNSUBSCRIBE_PRESENT',
      ok: listUnsubOk,
      detail: listUnsubOk
        ? `List-Unsubscribe present: ${listUnsub}`
        : 'bulk sender without a valid List-Unsubscribe header (mailto: or https:)',
    });

    const oneClick = headerValue(message, 'List-Unsubscribe-Post');
    const oneClickOk = oneClick !== null && /list-unsubscribe=one-click/i.test(oneClick);
    findings.push({
      rule: 'ONE_CLICK_UNSUBSCRIBE',
      ok: oneClickOk,
      detail: oneClickOk
        ? 'RFC 8058 one-click unsubscribe supported'
        : 'missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders)',
    });
  }

  return findings;
}

export function checkZone(zone: ZoneFile, scenario: SendScenario): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const domain = fromDomain(scenario);
  const returnPathDomain = scenario.mailFrom.split('@')[1]?.toLowerCase() ?? domain;

  for (const name of new Set([domain, returnPathDomain])) {
    const txt = (zone[name]?.TXT ?? []) as string[];
    const spfRecords = txt.filter(v => /^v=spf1(\s|$)/i.test(v));
    findings.push({
      rule: `SPF_SINGLE_RECORD:${name}`,
      ok: spfRecords.length <= 1,
      detail:
        spfRecords.length <= 1
          ? `${spfRecords.length} SPF record at ${name}`
          : `${spfRecords.length} v=spf1 TXT records at ${name} — multiple records yield permerror (RFC 7208 §4.5)`,
    });
  }

  return findings;
}
