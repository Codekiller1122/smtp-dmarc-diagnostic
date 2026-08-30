import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { runCheckSuite } from '../lab/check-suite.js';
import { loadZone, createResolver } from '../lab/zone.js';
import { composeMessage, LAB_DATE } from '../lab/compose.js';
import { authenticateMessage, LAB_MTA } from '../lab/authenticate.js';
import { loadScenario } from '../lab/case-files.js';
import type { ZoneFile } from '../lab/types.js';

export interface KeyPair {
  privatePem: string;
  publicPem: string;
}

/** Scenario as stored on disk: DKIM entries reference key files. */
export interface ScenarioSpec {
  mailFrom: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  ip: string;
  helo: string;
  dkim?: { domain: string; selector: string; keyFile: string }[];
  extraHeaders?: Record<string, string>;
  bodyAppendAfterSigning?: string;
  bulk: boolean;
}

export interface DmarcRow {
  sourceIp: string;
  count: number;
  disposition: 'none' | 'quarantine' | 'reject';
  dkim: 'pass' | 'fail';
  spf: 'pass' | 'fail';
  headerFrom: string;
  authDkim?: { domain: string; selector?: string; result: string }[];
  authSpf?: { domain: string; scope?: string; result: string }[];
}

export interface DmarcReportSpec {
  filename: string;
  org: string;
  email: string;
  reportId: string;
  domain: string;
  p: string;
  sp?: string;
  adkim?: string;
  aspf?: string;
  pct?: number;
  beginIso: string;
  endIso: string;
  rows: DmarcRow[];
}

export interface GreenConditions {
  /** Fixed zone must publish at least this DMARC policy. */
  dmarcPolicyAtLeast?: 'quarantine' | 'reject';
  /** The correct resolution is to change nothing (the NONE case). */
  requireNoChanges?: boolean;
}

export interface CaseSpec {
  id: string;
  title: string;
  /** DKIM key names to generate under keys/ (both .private.pem and .public.pem). */
  keys: string[];
  ticket: string;
  zone: ZoneFile;
  scenario: ScenarioSpec;
  dmarcReports: DmarcReportSpec[];
  defects: string[];
  explanation: string;
  greenConditions?: GreenConditions;
  /**
   * The live check may legitimately be green as authored (e.g. DMARC_POLICY_WEAK,
   * where the defect is only visible in the aggregate-report evidence).
   */
  brokenGreenOk?: boolean;
  /** Reference fix proving solvability; defaults to the originals (NONE case). */
  fixedZone?: ZoneFile;
  fixedScenario?: ScenarioSpec;
}

/** Zone value helper: a DKIM TXT record backed by a generated public key file. */
export function dk(keyName: string, flags?: string): { $dkim: string; flags?: string } {
  return flags ? { $dkim: `keys/${keyName}.public.pem`, flags } : { $dkim: `keys/${keyName}.public.pem` };
}

export function keyFile(keyName: string): string {
  return `keys/${keyName}.private.pem`;
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderDmarcXml(spec: DmarcReportSpec): string {
  const begin = Math.floor(new Date(spec.beginIso).getTime() / 1000);
  const end = Math.floor(new Date(spec.endIso).getTime() / 1000);
  const rows = spec.rows
    .map(r => {
      const dkimAuth = (r.authDkim ?? [])
        .map(
          a =>
            `      <dkim>\n        <domain>${xmlEscape(a.domain)}</domain>\n${
              a.selector ? `        <selector>${xmlEscape(a.selector)}</selector>\n` : ''
            }        <result>${a.result}</result>\n      </dkim>`
        )
        .join('\n');
      const spfAuth = (r.authSpf ?? [])
        .map(
          a =>
            `      <spf>\n        <domain>${xmlEscape(a.domain)}</domain>\n        <scope>${a.scope ?? 'mfrom'}</scope>\n        <result>${a.result}</result>\n      </spf>`
        )
        .join('\n');
      return `  <record>
    <row>
      <source_ip>${r.sourceIp}</source_ip>
      <count>${r.count}</count>
      <policy_evaluated>
        <disposition>${r.disposition}</disposition>
        <dkim>${r.dkim}</dkim>
        <spf>${r.spf}</spf>
      </policy_evaluated>
    </row>
    <identifiers>
      <header_from>${xmlEscape(r.headerFrom)}</header_from>
    </identifiers>
    <auth_results>
${[dkimAuth, spfAuth].filter(Boolean).join('\n')}
    </auth_results>
  </record>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<feedback>
  <report_metadata>
    <org_name>${xmlEscape(spec.org)}</org_name>
    <email>${xmlEscape(spec.email)}</email>
    <report_id>${xmlEscape(spec.reportId)}</report_id>
    <date_range>
      <begin>${begin}</begin>
      <end>${end}</end>
    </date_range>
  </report_metadata>
  <policy_published>
    <domain>${xmlEscape(spec.domain)}</domain>
    <adkim>${spec.adkim ?? 'r'}</adkim>
    <aspf>${spec.aspf ?? 'r'}</aspf>
    <p>${spec.p}</p>
    <sp>${spec.sp ?? spec.p}</sp>
    <pct>${spec.pct ?? 100}</pct>
  </policy_published>
${rows}
</feedback>
`;
}

function ensureKeys(caseDir: string, names: string[]): void {
  const keysDir = join(caseDir, 'keys');
  mkdirSync(keysDir, { recursive: true });
  for (const name of names) {
    const privPath = join(keysDir, `${name}.private.pem`);
    const pubPath = join(keysDir, `${name}.public.pem`);
    if (existsSync(privPath) && existsSync(pubPath)) continue;
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }) as string);
    writeFileSync(pubPath, publicKey.export({ type: 'spki', format: 'pem' }) as string);
  }
}

/**
 * Renders the raw-message capture a customer can realistically produce: the
 * delivery trace and full source, WITHOUT the receiving MTA's
 * Authentication-Results. Spam-folder victims have no receiving-side verdicts
 * (nothing bounces) — computing verdicts is the diagnostician's job, which is
 * exactly the skill under evaluation.
 */
async function renderReceivedSample(caseDir: string, spec: CaseSpec): Promise<string> {
  const zone = loadZone(join(caseDir, 'zone.json'));
  const scenario = loadScenario(caseDir);
  const resolver = createResolver(zone);
  const message = await composeMessage(scenario, spec.id);
  // Compose+authenticate is still exercised here so fixture generation fails
  // loudly if a case's pipeline is inconsistent.
  await authenticateMessage(message, scenario, resolver);
  const received = `Received: from ${scenario.helo} (${scenario.helo} [${scenario.ip}]) by ${LAB_MTA} with ESMTPS id ${spec.id}-0001; ${LAB_DATE.toUTCString()}`;
  return [`Delivered-To: ${scenario.to}`, received, message].join('\n') + '\n';
}

const POLICY_RANK: Record<string, number> = { none: 0, quarantine: 1, reject: 2 };

function dmarcPolicyOf(zone: ZoneFile, fromDomain: string): string | null {
  const txt = (zone[`_dmarc.${fromDomain}`]?.TXT ?? []) as string[];
  const rec = txt.find(v => typeof v === 'string' && /^v=DMARC1/i.test(v));
  const m = rec?.match(/\bp=(\w+)/i);
  return m ? m[1].toLowerCase() : null;
}

export async function buildCase(rootDir: string, spec: CaseSpec): Promise<string[]> {
  const caseDir = join(rootDir, spec.id);
  rmSync(join(caseDir, 'dmarc-reports'), { recursive: true, force: true });
  mkdirSync(join(caseDir, 'dmarc-reports'), { recursive: true });
  mkdirSync(join(caseDir, 'expected'), { recursive: true });
  ensureKeys(caseDir, spec.keys);

  writeFileSync(join(caseDir, 'ticket.md'), spec.ticket.trim() + '\n');
  writeFileSync(join(caseDir, 'zone.json'), JSON.stringify(spec.zone, null, 2) + '\n');
  writeFileSync(join(caseDir, 'scenario.json'), JSON.stringify(spec.scenario, null, 2) + '\n');
  for (const report of spec.dmarcReports) {
    writeFileSync(join(caseDir, 'dmarc-reports', report.filename), renderDmarcXml(report));
  }
  writeFileSync(
    join(caseDir, 'answer.json'),
    JSON.stringify(
      {
        caseId: spec.id,
        title: spec.title,
        defects: spec.defects,
        explanation: spec.explanation,
        greenConditions: spec.greenConditions ?? {},
      },
      null,
      2
    ) + '\n'
  );
  writeFileSync(
    join(caseDir, 'expected', 'fixed-zone.json'),
    JSON.stringify(spec.fixedZone ?? spec.zone, null, 2) + '\n'
  );
  writeFileSync(
    join(caseDir, 'expected', 'fixed-scenario.json'),
    JSON.stringify(spec.fixedScenario ?? spec.scenario, null, 2) + '\n'
  );

  writeFileSync(join(caseDir, 'headers.txt'), await renderReceivedSample(caseDir, spec));

  // --- Validation: the case must be broken as authored and solvable as fixed ---
  const problems: string[] = [];
  const isNoneCase = spec.defects.length === 1 && spec.defects[0] === 'NONE';

  const broken = await runCheckSuite(caseDir, { caseId: spec.id });
  if (isNoneCase) {
    if (!broken.allGreen) {
      problems.push(`NONE case is not green as authored: ${broken.failures.join(', ')}`);
    }
  } else if (broken.allGreen && !spec.brokenGreenOk) {
    problems.push('defect case is unexpectedly all-green as authored');
  }

  const fixed = await runCheckSuite(caseDir, {
    zoneFile: 'expected/fixed-zone.json',
    scenarioFile: 'expected/fixed-scenario.json',
    caseId: spec.id,
  });
  if (!fixed.allGreen) {
    problems.push(`reference fix does not reach all-green: ${fixed.failures.join(', ')}`);
  }
  const needPolicy = spec.greenConditions?.dmarcPolicyAtLeast;
  if (needPolicy) {
    const fixedZone = loadZone(join(caseDir, 'expected', 'fixed-zone.json'), caseDir);
    const fromDomain = spec.scenario.from.match(/@([^>\s]+)/)?.[1].toLowerCase() ?? '';
    const policy = dmarcPolicyOf(fixedZone, fromDomain);
    if (!policy || POLICY_RANK[policy] < POLICY_RANK[needPolicy]) {
      problems.push(`reference fix policy p=${policy} is below required ${needPolicy}`);
    }
  }

  return problems.map(p => `${spec.id}: ${p}`);
}
