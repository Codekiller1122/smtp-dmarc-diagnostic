/**
 * Smoke test for the lab core: proves mailauth computes real SPF/DKIM/DMARC
 * verdicts against in-memory fixture DNS, across the defect archetypes the
 * eval cases will use. Run: pnpm lab:smoke
 */
import { generateKeyPairSync } from 'node:crypto';
import { createResolver, dkimTxtFromPublicKeyPem } from './zone.js';
import { composeMessage } from './compose.js';
import { authenticateMessage } from './authenticate.js';
import { checkProviderRules } from './provider-rules.js';
import type { ZoneFile, SendScenario } from './types.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
const dkimTxt = dkimTxtFromPublicKeyPem(publicPem);

const { privateKey: strayKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const strayPem = strayKey.export({ type: 'pkcs8', format: 'pem' }) as string;

const DOMAIN = 'acme-widgets.example';
const ESP_IP = '198.51.100.10';
const FORWARDER_IP = '203.0.113.77';

const baseZone: ZoneFile = {
  [DOMAIN]: { TXT: ['v=spf1 include:_spf.espmail.example ~all'], MX: [{ exchange: 'mx.espmail.example', priority: 10 }] },
  '_spf.espmail.example': { TXT: [`v=spf1 ip4:${ESP_IP} -all`] },
  [`s1._domainkey.${DOMAIN}`]: { TXT: [dkimTxt] },
  [`_dmarc.${DOMAIN}`]: { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@acme-widgets.example'] },
};

const baseScenario: SendScenario = {
  mailFrom: `bounces@${DOMAIN}`,
  from: `Acme Widgets <news@${DOMAIN}>`,
  to: 'customer@recipient-corp.example',
  subject: 'August newsletter',
  body: 'Hello!\nOur new widget line is here.\n',
  ip: ESP_IP,
  helo: 'mta1.espmail.example',
  dkim: [{ domain: DOMAIN, selector: 's1', privateKey: privatePem }],
  extraHeaders: {
    'List-Unsubscribe': `<mailto:unsub@${DOMAIN}>, <https://${DOMAIN}/unsub>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  },
  bulk: true,
};

function blowoutZone(): ZoneFile {
  const zone: ZoneFile = { ...baseZone };
  zone[DOMAIN] = { ...baseZone[DOMAIN], TXT: ['v=spf1 include:hop0.chain.example ~all'] };
  for (let i = 0; i < 11; i++) {
    zone[`hop${i}.chain.example`] = { TXT: [`v=spf1 include:hop${i + 1}.chain.example ~all`] };
  }
  zone['hop11.chain.example'] = { TXT: [`v=spf1 ip4:${ESP_IP} -all`] };
  return zone;
}

async function run(label: string, zone: ZoneFile, scenario: SendScenario) {
  const resolver = createResolver(zone);
  const message = await composeMessage(scenario, `smoke-${label}`);
  const verdict = await authenticateMessage(message, scenario, resolver);
  const rules = checkProviderRules(message, scenario, verdict);
  console.log(`\n=== ${label} ===`);
  console.log(`SPF:   ${verdict.spf.status} (domain=${verdict.spf.domain})`);
  for (const d of verdict.dkim) {
    console.log(`DKIM:  ${d.status} d=${d.signingDomain} s=${d.selector} aligned=${d.aligned}`);
  }
  console.log(`DMARC: ${verdict.dmarc.status} policy=${verdict.dmarc.policy} alignedSpf=${verdict.dmarc.alignedSpf} alignedDkim=${verdict.dmarc.alignedDkim}`);
  console.log(`Rules: ${rules.map(r => `${r.rule}=${r.ok ? 'ok' : 'FAIL'}`).join(' ')}`);
  console.log('--- Authentication-Results ---');
  console.log(verdict.authenticationResults.trim());
}

// 1. Healthy: everything aligned and passing.
await run('healthy', baseZone, baseScenario);

// 2. DKIM selector missing from DNS (signed with s2, zone only has s1).
await run('selector-missing', baseZone, {
  ...baseScenario,
  mailFrom: 'bounces@espmail.example', // ESP return-path: SPF passes but unaligned
  dkim: [{ domain: DOMAIN, selector: 's2', privateKey: privatePem }],
});

// 3. Zone key does not match the signing key (stale key after rotation).
await run(
  'key-mismatch',
  baseZone,
  { ...baseScenario, dkim: [{ domain: DOMAIN, selector: 's1', privateKey: strayPem }] }
);

// 4. SPF exceeds the 10-lookup limit -> permerror from the real RFC 7208 engine.
await run('spf-lookup-blowout', blowoutZone(), baseScenario);

// 5. Body rewritten after signing (footer middleware) -> DKIM body-hash fail.
await run('body-modified', baseZone, {
  ...baseScenario,
  bodyAppendAfterSigning: '\n--\nThis email was scanned by ComplianceGate(tm)\n',
});

// 6. Forwarded mail: SPF fails at the forwarder hop, DKIM still aligned-passes,
//    DMARC passes -> the "nothing is broken" trap case.
await run('forwarder-trap', baseZone, {
  ...baseScenario,
  ip: FORWARDER_IP,
  helo: 'fwd.university-alumni.example',
});
