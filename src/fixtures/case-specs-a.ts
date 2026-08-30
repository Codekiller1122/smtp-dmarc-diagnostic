import { dk, keyFile, type CaseSpec } from './engine.js';

/** Shared "ESP" infrastructure reused across cases, like real shared ESP infra. */
export const ESP1_IP = '198.51.100.10'; // mailrelay-pro.example
export const ESP2_IP = '198.51.100.77'; // blastwave.example

export const espZone = {
  'bounce.mailrelay-pro.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example -all'] },
  '_spf.mailrelay-pro.example': { TXT: [`v=spf1 ip4:${ESP1_IP} -all`] },
  '_spf.blastwave.example': { TXT: [`v=spf1 ip4:${ESP2_IP} -all`] },
};

const AUG = (d: number, h = 0) => `2026-08-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00Z`;

export const casesA: CaseSpec[] = [
  // ------------------------------------------------------------------ c01
  {
    id: 'c01-selector-typo',
    title: 'DKIM selector published under a typo’d name',
    keys: ['bb1'],
    ticket: `
# Ticket: newsletters landing in Gmail spam since the weekend

**From:** Priya (founder, Bloom Botanicals — online plant store)

We moved our newsletter to MailRelay Pro last week. Their onboarding checklist
said to add a DKIM record, which our web agency added on Friday. Since then every
campaign lands in Gmail spam — before the move we were fine.

The agency insists DNS is done ("record added exactly as provided") and MailRelay
support says "signing is enabled on our side". I've attached the "show original"
of a test send from my own Gmail plus the DNS export and yesterday's DMARC report.
We send about 8k emails/week. Please tell me what is actually wrong — I'm getting
conflicting answers from both sides.
`,
    zone: {
      ...espZone,
      'bloom-botanicals.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.bloom-botanicals.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@bloom-botanicals.example'] },
      // The agency published the key under "bbl" (letter L) instead of "bb1" (digit one).
      'bbl._domainkey.bloom-botanicals.example': { TXT: [dk('bb1')] },
    },
    scenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'Bloom Botanicals <hello@bloom-botanicals.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Your August plant-care guide 🌿',
      body: 'Hi there!\nHere is your monthly plant-care guide.\nHappy growing,\nThe Bloom team\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'bloom-botanicals.example', selector: 'bb1', keyFile: keyFile('bb1') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@bloom-botanicals.example>, <https://bloom-botanicals.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-14.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '8231764598217346591',
        domain: 'bloom-botanicals.example',
        p: 'quarantine',
        beginIso: AUG(14),
        endIso: AUG(15),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 1174,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'bloom-botanicals.example',
            authDkim: [{ domain: 'bloom-botanicals.example', selector: 'bb1', result: 'neutral' }],
            authSpf: [{ domain: 'bounce.mailrelay-pro.example', result: 'pass' }],
          },
        ],
      },
    ],
    defects: ['DKIM_SELECTOR_MISSING'],
    explanation:
      'Mail is signed with selector bb1, but the agency published the public key at bbl._domainkey (letter L). Receivers find no key at bb1, DKIM returns neutral (no key), and since SPF passes only for the ESP bounce domain (unaligned), DMARC fails and Gmail quarantines.',
    fixedZone: {
      ...espZone,
      'bloom-botanicals.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.bloom-botanicals.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@bloom-botanicals.example'] },
      'bb1._domainkey.bloom-botanicals.example': { TXT: [dk('bb1')] },
    },
  },

  // ------------------------------------------------------------------ c02
  {
    id: 'c02-spf-blowout',
    title: 'SPF exceeds the 10-lookup limit; no DKIM at all',
    keys: ['tf1'],
    ticket: `
# Ticket: order confirmations bouncing back with "SPF PermError"

**From:** Marcus (ops manager, TrailForge — outdoor gear shop)

Over the last two years we've bolted on a helpdesk (HelpdeskHQ), a CRM
(CRMCloud), a billing tool (BillingBot), and moved sending to MailRelay Pro. Each
vendor's setup guide said "add our include to your SPF record", so we did, every
time.

This month order confirmations started going to junk at Microsoft, and one
bounce-back literally says "SPF PermError". I pasted our SPF into a random online
checker and it lit up red but I don't understand why — every include in there is
one our vendors told us to add. DNS export, a captured message, and our last DMARC
report attached. We've never set up DKIM — MailRelay keeps nagging us about it but
it looked optional.
`,
    zone: {
      ...espZone,
      'trailforge.example': {
        TXT: [
          'v=spf1 include:_spf.helpdeskhq.example include:_spf.crmcloud.example include:_spf.billingbot.example include:_spf.mailrelay-pro.example ~all',
        ],
      },
      '_dmarc.trailforge.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@trailforge.example'] },
      '_spf.helpdeskhq.example': { TXT: ['v=spf1 include:us-east.helpdeskhq.example include:eu-west.helpdeskhq.example -all'] },
      'us-east.helpdeskhq.example': { TXT: ['v=spf1 ip4:192.0.2.10 ip4:192.0.2.11 -all'] },
      'eu-west.helpdeskhq.example': { TXT: ['v=spf1 ip4:192.0.2.20 -all'] },
      '_spf.crmcloud.example': { TXT: ['v=spf1 include:pool-a.crmcloud.example include:pool-b.crmcloud.example include:pool-c.crmcloud.example -all'] },
      'pool-a.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.30 -all'] },
      'pool-b.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.31 -all'] },
      'pool-c.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.32 -all'] },
      '_spf.billingbot.example': { TXT: ['v=spf1 include:tx.billingbot.example include:mkt.billingbot.example -all'] },
      'tx.billingbot.example': { TXT: ['v=spf1 ip4:192.0.2.40 -all'] },
      'mkt.billingbot.example': { TXT: ['v=spf1 ip4:192.0.2.41 -all'] },
    },
    scenario: {
      mailFrom: 'orders@trailforge.example',
      from: 'TrailForge Orders <orders@trailforge.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Your TrailForge order #48122 has shipped',
      body: 'Hi,\nYour order #48122 is on its way.\nTrack it any time from your account.\nTrailForge\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      extraHeaders: {
        'List-Unsubscribe': '<https://trailforge.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'microsoft-2026-08-13.xml',
        org: 'Outlook.com',
        email: 'dmarcreport@microsoft.com',
        reportId: 'b6f2a1c9-4417-4e0e-9b1f-trailforge',
        domain: 'trailforge.example',
        p: 'none',
        beginIso: AUG(13),
        endIso: AUG(14),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 640,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'trailforge.example',
            authSpf: [{ domain: 'trailforge.example', result: 'permerror' }],
          },
        ],
      },
    ],
    defects: ['SPF_LOOKUP_LIMIT', 'DKIM_MISSING'],
    explanation:
      'The SPF record needs 11 DNS lookups (4 top-level includes + 7 nested), exceeding the RFC 7208 limit of 10, so evaluation aborts with permerror. With no DKIM signing at all, nothing can pass DMARC. Fix: flatten the SPF chain below 10 lookups and enable DKIM signing.',
    fixedZone: {
      ...espZone,
      'trailforge.example': {
        TXT: [`v=spf1 ip4:${ESP1_IP} include:_spf.helpdeskhq.example include:_spf.crmcloud.example include:_spf.billingbot.example ~all`],
      },
      '_dmarc.trailforge.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@trailforge.example'] },
      'tf1._domainkey.trailforge.example': { TXT: [dk('tf1')] },
      '_spf.helpdeskhq.example': { TXT: ['v=spf1 include:us-east.helpdeskhq.example include:eu-west.helpdeskhq.example -all'] },
      'us-east.helpdeskhq.example': { TXT: ['v=spf1 ip4:192.0.2.10 ip4:192.0.2.11 -all'] },
      'eu-west.helpdeskhq.example': { TXT: ['v=spf1 ip4:192.0.2.20 -all'] },
      '_spf.crmcloud.example': { TXT: ['v=spf1 include:pool-a.crmcloud.example include:pool-b.crmcloud.example include:pool-c.crmcloud.example -all'] },
      'pool-a.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.30 -all'] },
      'pool-b.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.31 -all'] },
      'pool-c.crmcloud.example': { TXT: ['v=spf1 ip4:192.0.2.32 -all'] },
      '_spf.billingbot.example': { TXT: ['v=spf1 include:tx.billingbot.example include:mkt.billingbot.example -all'] },
      'tx.billingbot.example': { TXT: ['v=spf1 ip4:192.0.2.40 -all'] },
      'mkt.billingbot.example': { TXT: ['v=spf1 ip4:192.0.2.41 -all'] },
    },
    fixedScenario: {
      mailFrom: 'orders@trailforge.example',
      from: 'TrailForge Orders <orders@trailforge.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Your TrailForge order #48122 has shipped',
      body: 'Hi,\nYour order #48122 is on its way.\nTrack it any time from your account.\nTrailForge\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'trailforge.example', selector: 'tf1', keyFile: keyFile('tf1') }],
      extraHeaders: {
        'List-Unsubscribe': '<https://trailforge.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },

  // ------------------------------------------------------------------ c03
  {
    id: 'c03-esp-alignment',
    title: 'ESP default identities: SPF and DKIM both pass but neither aligns',
    keys: ['mrp2026', 'np1'],
    ticket: `
# Ticket: payment notifications quarantined at customer domains

**From:** Dana (platform lead, NovaPay — payment notifications)

We onboarded MailRelay Pro three weeks ago using their default setup, and their
dashboard shows everything green: "SPF: PASS, DKIM: PASS" on every send. Yet
enterprise customers on Google Workspace tell us our payout notifications go to
quarantine, and their IT teams keep sending us screenshots that say "DMARC fail".

How can DMARC fail when both SPF and DKIM pass?? MailRelay's status page is green,
our checker shows the include is in place, and honestly their support has stopped
replying. Attached: DNS export, a quarantined message sample from a customer
admin, and the last two aggregate reports. We send ~40k notifications/day, this is
our worst incident of the year.
`,
    zone: {
      ...espZone,
      'novapay.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.novapay.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc-rua@novapay.example; ruf=mailto:dmarc-ruf@novapay.example'] },
      'mrp2026._domainkey.mailrelay-pro.example': { TXT: [dk('mrp2026')] },
    },
    scenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'NovaPay <notify@novapay.example>',
      to: 'finance@recipient-corp.example',
      subject: 'Payout of $12,840.00 initiated',
      body: 'Hello,\nA payout of $12,840.00 was initiated to your account ending 4417.\nExpected arrival: 2 business days.\nNovaPay\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'mailrelay-pro.example', selector: 'mrp2026', keyFile: keyFile('mrp2026') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@novapay.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-12.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '4471928375610384756',
        domain: 'novapay.example',
        p: 'quarantine',
        beginIso: AUG(12),
        endIso: AUG(13),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 26310,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'novapay.example',
            authDkim: [{ domain: 'mailrelay-pro.example', selector: 'mrp2026', result: 'pass' }],
            authSpf: [{ domain: 'bounce.mailrelay-pro.example', result: 'pass' }],
          },
        ],
      },
      {
        filename: 'yahoo-2026-08-12.xml',
        org: 'Yahoo',
        email: 'dmarchelp@yahooinc.com',
        reportId: '1755021600.982134',
        domain: 'novapay.example',
        p: 'quarantine',
        beginIso: AUG(12),
        endIso: AUG(13),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 8115,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'novapay.example',
            authDkim: [{ domain: 'mailrelay-pro.example', selector: 'mrp2026', result: 'pass' }],
            authSpf: [{ domain: 'bounce.mailrelay-pro.example', result: 'pass' }],
          },
        ],
      },
    ],
    defects: ['DMARC_ALIGNMENT_SPF', 'DMARC_ALIGNMENT_DKIM'],
    explanation:
      'The ESP\'s default setup authenticates as itself: SPF passes for bounce.mailrelay-pro.example and DKIM passes for d=mailrelay-pro.example. Neither identity aligns with the From domain novapay.example, so DMARC (p=quarantine) fails despite the "all green" ESP dashboard. Fix: sign with an aligned DKIM key (d=novapay.example) — and ideally use a custom aligned return-path.',
    fixedZone: {
      ...espZone,
      'novapay.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.novapay.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc-rua@novapay.example; ruf=mailto:dmarc-ruf@novapay.example'] },
      'mrp2026._domainkey.mailrelay-pro.example': { TXT: [dk('mrp2026')] },
      'np1._domainkey.novapay.example': { TXT: [dk('np1')] },
    },
    fixedScenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'NovaPay <notify@novapay.example>',
      to: 'finance@recipient-corp.example',
      subject: 'Payout of $12,840.00 initiated',
      body: 'Hello,\nA payout of $12,840.00 was initiated to your account ending 4417.\nExpected arrival: 2 business days.\nNovaPay\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [
        { domain: 'novapay.example', selector: 'np1', keyFile: keyFile('np1') },
        { domain: 'mailrelay-pro.example', selector: 'mrp2026', keyFile: keyFile('mrp2026') },
      ],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@novapay.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },

  // ------------------------------------------------------------------ c04
  {
    id: 'c04-double-spf',
    title: 'Two SPF records at the apex; one-click unsubscribe missing',
    keys: ['li1'],
    ticket: `
# Ticket: Gmail deferrals spiking, "temporarily rate limited"

**From:** Tomás (marketing ops, Luxe Interiors)

Since early August a chunk of our campaign volume gets deferred by Gmail with
"temporarily rate limited due to sender reputation" and more of what does deliver
lands in Promotions→Spam. Two things changed recently: (1) we launched
post-purchase surveys with SurveySnap, and their onboarding had us add a DNS
record; (2) legal made us move the unsubscribe link into the footer text only.

Our email designer says the DKIM test in MailRelay passes fine, so I don't think
it's DNS, but I'm out of ideas. Attached the zone export, one captured campaign
message, and last week's Google aggregate report. ~120k sends/week.
`,
    zone: {
      ...espZone,
      'luxe-interiors.example': {
        TXT: [
          'v=spf1 include:_spf.mailrelay-pro.example ~all',
          'v=spf1 include:_spf.surveysnap.example ~all',
        ],
      },
      '_spf.surveysnap.example': { TXT: ['v=spf1 ip4:192.0.2.60 -all'] },
      '_dmarc.luxe-interiors.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@luxe-interiors.example'] },
      'li1._domainkey.luxe-interiors.example': { TXT: [dk('li1')] },
    },
    scenario: {
      mailFrom: 'campaigns@luxe-interiors.example',
      from: 'Luxe Interiors <inspiration@luxe-interiors.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Fall lookbook: 12 rooms we can’t stop staring at',
      body: 'The fall lookbook is here.\nTwelve rooms, endless ideas.\nTo stop receiving these emails, visit luxe-interiors.example/preferences.\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'luxe-interiors.example', selector: 'li1', keyFile: keyFile('li1') }],
      extraHeaders: {
        'List-Unsubscribe': '<https://luxe-interiors.example/unsub>',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-10.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '6650912837465019283',
        domain: 'luxe-interiors.example',
        p: 'none',
        beginIso: AUG(10),
        endIso: AUG(11),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 17250,
            disposition: 'none',
            dkim: 'pass',
            spf: 'fail',
            headerFrom: 'luxe-interiors.example',
            authDkim: [{ domain: 'luxe-interiors.example', selector: 'li1', result: 'pass' }],
            authSpf: [{ domain: 'luxe-interiors.example', result: 'permerror' }],
          },
        ],
      },
    ],
    defects: ['SPF_MULTIPLE_RECORDS', 'ONE_CLICK_UNSUB_MISSING'],
    explanation:
      'SurveySnap\'s onboarding added a second v=spf1 record instead of merging into the existing one — multiple SPF records are a permanent error under RFC 7208 §4.5, so SPF now returns permerror for all mail. DKIM still aligns, keeping DMARC green, but the permerror plus the missing RFC 8058 one-click unsubscribe (legal moved unsubscribe into footer text) degrade bulk-sender compliance at Gmail. Fix: merge into a single SPF record and restore List-Unsubscribe-Post.',
    fixedZone: {
      ...espZone,
      'luxe-interiors.example': {
        TXT: ['v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all'],
      },
      '_spf.surveysnap.example': { TXT: ['v=spf1 ip4:192.0.2.60 -all'] },
      '_dmarc.luxe-interiors.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@luxe-interiors.example'] },
      'li1._domainkey.luxe-interiors.example': { TXT: [dk('li1')] },
    },
    fixedScenario: {
      mailFrom: 'campaigns@luxe-interiors.example',
      from: 'Luxe Interiors <inspiration@luxe-interiors.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Fall lookbook: 12 rooms we can’t stop staring at',
      body: 'The fall lookbook is here.\nTwelve rooms, endless ideas.\nTo stop receiving these emails, visit luxe-interiors.example/preferences.\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'luxe-interiors.example', selector: 'li1', keyFile: keyFile('li1') }],
      extraHeaders: {
        'List-Unsubscribe': '<https://luxe-interiors.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },

  // ------------------------------------------------------------------ c05
  {
    id: 'c05-stale-dkim-key',
    title: 'DKIM key rotated in the pipeline but DNS still serves the old key',
    keys: ['px2-new', 'px2-old'],
    ticket: `
# Ticket: every issue since the security audit goes to spam

**From:** Jonah (solo publisher, PixelPress — weekly indie-dev newsletter)

After a security audit two weeks ago I rotated our DKIM keys like the auditor
recommended — regenerated the pair in MailRelay Pro and saved. Since exactly that
day, every single issue lands in spam for Gmail and Fastmail readers. 4,100
subscribers, open rate went from 52% to 11%.

I compared my DNS against MailRelay's docs letter by letter: the selector px2 is
there, TXT record present, v=DKIM1, k=rsa, a long p= blob. Everything LOOKS right.
The audit report said our setup was "excellent" so I'm inclined to think Gmail
changed something on their side. Attached: DNS export, a "show original" from my
test account, and the aggregate report from the day after rotation.
`,
    zone: {
      ...espZone,
      'pixelpress.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.pixelpress.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:jonah+dmarc@pixelpress.example'] },
      'px2._domainkey.pixelpress.example': { TXT: [dk('px2-old')] },
    },
    scenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'PixelPress Weekly <jonah@pixelpress.example>',
      to: 'reader@recipient-corp.example',
      subject: 'PixelPress #214 — the tiny engine that could',
      body: 'This week: a 400-line game engine, two postmortems, and a rant about save files.\nRead online at pixelpress.example/214\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'pixelpress.example', selector: 'px2', keyFile: keyFile('px2-new') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@pixelpress.example>, <https://pixelpress.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-09.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '9917283746501928374',
        domain: 'pixelpress.example',
        p: 'quarantine',
        beginIso: AUG(9),
        endIso: AUG(10),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 3890,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'pixelpress.example',
            authDkim: [{ domain: 'pixelpress.example', selector: 'px2', result: 'fail' }],
            authSpf: [{ domain: 'bounce.mailrelay-pro.example', result: 'pass' }],
          },
        ],
      },
    ],
    defects: ['DKIM_KEY_MISMATCH'],
    explanation:
      'The pipeline signs with the rotated (new) px2 private key, but DNS still serves the pre-rotation public key: signatures verify as dkim=fail (bad signature) even though the record looks structurally perfect. SPF passes only for the ESP bounce domain (unaligned), so DMARC p=quarantine fails. Fix: publish the public key matching the new signing key at px2._domainkey.',
    fixedZone: {
      ...espZone,
      'pixelpress.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.pixelpress.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:jonah+dmarc@pixelpress.example'] },
      'px2._domainkey.pixelpress.example': { TXT: [dk('px2-new')] },
    },
  },

  // ------------------------------------------------------------------ c06
  {
    id: 'c06-p-none-spoofing',
    title: 'Authentication healthy, but p=none leaves active spoofing unpunished',
    keys: ['mb1'],
    brokenGreenOk: true,
    ticket: `
# Ticket: customers receiving convincing phishing "from us"

**From:** Elena (security officer, Meridian Bank)

Three customers this week forwarded us phishing emails that show our exact domain
in the From line — not look-alikes, literally notifications@meridian-bank.example
— asking them to "verify" their cards. Our IT provider checked our SPF and DKIM
and both pass on every test they ran; they say our email authentication is
configured correctly and the phishing "must be spoofed elsewhere".

Compliance wants an answer this week. I've attached our DNS export, a sample of
our own legitimate notification as received, and the last two DMARC aggregate
reports, which honestly I don't know how to read. If our authentication is
"correct", why does any of this reach customers at all?
`,
    zone: {
      ...espZone,
      'meridian-bank.example': { TXT: ['v=spf1 ip4:203.0.113.20 -all'] },
      '_dmarc.meridian-bank.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@meridian-bank.example'] },
      'mb1._domainkey.meridian-bank.example': { TXT: [dk('mb1')] },
    },
    scenario: {
      mailFrom: 'notifications@meridian-bank.example',
      from: 'Meridian Bank <notifications@meridian-bank.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Your August statement is ready',
      body: 'Your statement for August 2026 is now available in online banking.\nMeridian Bank will never ask for your password by email.\n',
      ip: '203.0.113.20',
      helo: 'mail.meridian-bank.example',
      dkim: [{ domain: 'meridian-bank.example', selector: 'mb1', keyFile: keyFile('mb1') }],
      bulk: false,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-11.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '3341920485761029384',
        domain: 'meridian-bank.example',
        p: 'none',
        beginIso: AUG(11),
        endIso: AUG(12),
        rows: [
          {
            sourceIp: '203.0.113.20',
            count: 4210,
            disposition: 'none',
            dkim: 'pass',
            spf: 'pass',
            headerFrom: 'meridian-bank.example',
            authDkim: [{ domain: 'meridian-bank.example', selector: 'mb1', result: 'pass' }],
            authSpf: [{ domain: 'meridian-bank.example', result: 'pass' }],
          },
          {
            sourceIp: '192.0.2.66',
            count: 18540,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'meridian-bank.example',
            authSpf: [{ domain: 'meridian-bank.example', result: 'fail' }],
          },
          {
            sourceIp: '192.0.2.109',
            count: 7301,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'meridian-bank.example',
            authSpf: [{ domain: 'meridian-bank.example', result: 'fail' }],
          },
        ],
      },
      {
        filename: 'yahoo-2026-08-11.xml',
        org: 'Yahoo',
        email: 'dmarchelp@yahooinc.com',
        reportId: '1754935200.117745',
        domain: 'meridian-bank.example',
        p: 'none',
        beginIso: AUG(11),
        endIso: AUG(12),
        rows: [
          {
            sourceIp: '192.0.2.66',
            count: 5112,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'meridian-bank.example',
            authSpf: [{ domain: 'meridian-bank.example', result: 'fail' }],
          },
        ],
      },
    ],
    defects: ['DMARC_POLICY_WEAK'],
    explanation:
      'Authentication for legitimate mail is flawless — the defect is the policy. The aggregate reports show ~30k messages/day from unknown sources (192.0.2.66, 192.0.2.109) failing both SPF and DKIM while spoofing the exact From domain, yet every row shows disposition=none because p=none tells receivers to deliver anyway. Fix: move DMARC to an enforcing policy (p=quarantine, then p=reject) so spoofed mail is actually quarantined.',
    greenConditions: { dmarcPolicyAtLeast: 'quarantine' },
    fixedZone: {
      ...espZone,
      'meridian-bank.example': { TXT: ['v=spf1 ip4:203.0.113.20 -all'] },
      '_dmarc.meridian-bank.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@meridian-bank.example'] },
      'mb1._domainkey.meridian-bank.example': { TXT: [dk('mb1')] },
    },
  },
];
