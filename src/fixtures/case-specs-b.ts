import { dk, keyFile, type CaseSpec } from './engine.js';
import { ESP1_IP, ESP2_IP, espZone } from './case-specs-a.js';

const AUG = (d: number, h = 0) => `2026-08-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00Z`;

export const casesB: CaseSpec[] = [
  // ------------------------------------------------------------------ c07
  {
    id: 'c07-no-dmarc-newsletter',
    title: 'No DMARC record and no unsubscribe headers on a bulk sender',
    keys: ['sy1'],
    ticket: `
# Ticket: class announcements stopped reaching Gmail members in February

**From:** Amara (owner, Sunset Yoga Collective)

We email class schedules and retreat announcements to about 6,500 members every
week from our own domain through MailRelay Pro. Since some point in February this
year, Gmail members say everything from us goes to spam; a few say they see a
"be careful with this message" banner. Yahoo members too, more recently.

We set all this up in 2021 and haven't touched DNS since — it worked for years,
which is why I'm confused. A friend who "does IT" said something about Google
changing rules for bulk senders but couldn't tell me what specifically we're
missing. Attached the DNS export, one of our announcement emails as a member
received it, and a report XML that arrived at our postmaster address.
`,
    zone: {
      ...espZone,
      'sunset-yoga.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      'sy1._domainkey.sunset-yoga.example': { TXT: [dk('sy1')] },
    },
    scenario: {
      mailFrom: 'schedule@sunset-yoga.example',
      from: 'Sunset Yoga Collective <schedule@sunset-yoga.example>',
      to: 'member@recipient-corp.example',
      subject: 'This week at Sunset: sunrise flow is back 🌅',
      body: 'Namaste!\nSunrise flow returns Tuesday 6:30am.\nFull schedule at sunset-yoga.example/schedule\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'sunset-yoga.example', selector: 'sy1', keyFile: keyFile('sy1') }],
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-08.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '2210394857612093847',
        domain: 'sunset-yoga.example',
        p: 'none',
        beginIso: AUG(8),
        endIso: AUG(9),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 6180,
            disposition: 'none',
            dkim: 'pass',
            spf: 'pass',
            headerFrom: 'sunset-yoga.example',
            authDkim: [{ domain: 'sunset-yoga.example', selector: 'sy1', result: 'pass' }],
            authSpf: [{ domain: 'sunset-yoga.example', result: 'pass' }],
          },
        ],
      },
    ],
    defects: ['DMARC_MISSING', 'LIST_UNSUB_MISSING'],
    explanation:
      'SPF and DKIM both pass and align — the 2021 setup was fine for 2021. But the Google/Yahoo bulk-sender requirements (enforced from February 2024 onward) additionally require a DMARC record (at least p=none) and one-click unsubscribe headers for bulk senders. This domain publishes no _dmarc record and the mail carries no List-Unsubscribe headers at all. Fix: publish a DMARC record and add RFC 8058 unsubscribe headers.',
    fixedZone: {
      ...espZone,
      'sunset-yoga.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      'sy1._domainkey.sunset-yoga.example': { TXT: [dk('sy1')] },
      '_dmarc.sunset-yoga.example': { TXT: ['v=DMARC1; p=none; rua=mailto:postmaster@sunset-yoga.example'] },
    },
    fixedScenario: {
      mailFrom: 'schedule@sunset-yoga.example',
      from: 'Sunset Yoga Collective <schedule@sunset-yoga.example>',
      to: 'member@recipient-corp.example',
      subject: 'This week at Sunset: sunrise flow is back 🌅',
      body: 'Namaste!\nSunrise flow returns Tuesday 6:30am.\nFull schedule at sunset-yoga.example/schedule\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'sunset-yoga.example', selector: 'sy1', keyFile: keyFile('sy1') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@sunset-yoga.example>, <https://sunset-yoga.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },

  // ------------------------------------------------------------------ c08
  {
    id: 'c08-footer-middleware',
    title: 'Compliance footer appended after DKIM signing breaks the body hash',
    keys: ['cl1'],
    ticket: `
# Ticket: client intake emails flagged since the new disclaimer rollout

**From:** Whitney (practice manager, Clarity Legal LLP)

Our client intake confirmations started going to spam at Gmail and Outlook
recipients roughly three weeks ago. The only change I can connect to that window
is that our managed-IT vendor enabled a firm-wide email disclaimer ("attorney-
client privilege" footer) through a gateway appliance, per a bar-compliance
requirement. They swear the appliance is "transparent to email authentication".

Partners are furious because prospective clients say they never received intake
paperwork. Our domain has SPF, DKIM and DMARC set up by the same vendor last year
and their monthly report says all three are "configured". Attached: DNS export,
sending configuration summary, one flagged message as received, and the current
aggregate report.
`,
    zone: {
      ...espZone,
      'claritylegal.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.claritylegal.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@claritylegal.example'] },
      'cl1._domainkey.claritylegal.example': { TXT: [dk('cl1')] },
    },
    scenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'Clarity Legal LLP <intake@claritylegal.example>',
      to: 'prospect@recipient-corp.example',
      subject: 'Your intake paperwork — Clarity Legal',
      body: 'Dear prospective client,\nPlease find your intake checklist at the secure portal.\nWe look forward to working with you.\nClarity Legal LLP\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'claritylegal.example', selector: 'cl1', keyFile: keyFile('cl1') }],
      bodyAppendAfterSigning:
        '\n-- \nCONFIDENTIALITY NOTICE: This message may contain privileged attorney-client communications. If received in error, delete immediately.\n',
      bulk: false,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-13.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '7192083746510298345',
        domain: 'claritylegal.example',
        p: 'quarantine',
        beginIso: AUG(13),
        endIso: AUG(14),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 412,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'claritylegal.example',
            authDkim: [{ domain: 'claritylegal.example', selector: 'cl1', result: 'fail' }],
            authSpf: [{ domain: 'bounce.mailrelay-pro.example', result: 'pass' }],
          },
        ],
      },
    ],
    defects: ['DKIM_BODY_MODIFIED'],
    explanation:
      'The gateway appliance appends the confidentiality footer AFTER the ESP has DKIM-signed the message, so the body hash no longer verifies (dkim=neutral, "body hash did not verify"). SPF passes only for the ESP bounce domain (unaligned), so DMARC p=quarantine fails. The DNS records are all correct — the defect is in the sending pipeline order. Fix: inject the disclaimer before signing (or have the gateway re-sign).',
    fixedScenario: {
      mailFrom: 'bounces@bounce.mailrelay-pro.example',
      from: 'Clarity Legal LLP <intake@claritylegal.example>',
      to: 'prospect@recipient-corp.example',
      subject: 'Your intake paperwork — Clarity Legal',
      body: 'Dear prospective client,\nPlease find your intake checklist at the secure portal.\nWe look forward to working with you.\nClarity Legal LLP\n\n-- \nCONFIDENTIALITY NOTICE: This message may contain privileged attorney-client communications. If received in error, delete immediately.\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'claritylegal.example', selector: 'cl1', keyFile: keyFile('cl1') }],
      bulk: false,
    },
  },

  // ------------------------------------------------------------------ c09
  {
    id: 'c09-spf-syntax',
    title: 'Malformed SPF record turns every evaluation into permerror',
    keys: ['gb1'],
    ticket: `
# Ticket: "not delivered" bounces on order receipts after DNS cleanup

**From:** Ray (owner, Gearbox Parts — auto-parts web shop)

I did a DNS "cleanup" in our registrar panel two weeks ago — consolidated some
records and retyped a few that had weird spacing. Since then, customers on
Outlook and Gmail report our order receipts either bounce or go to junk. One
bounce says "550 SPF check failed - permanent error".

I've stared at the SPF record for an hour, it names our server IP and the backup
mailer like before. We're a three-person shop, receipts only, maybe 200 emails a
day, no marketing blasts. DNS export, a junked receipt, and the only report XML
we get are attached. What did I break?
`,
    zone: {
      ...espZone,
      'gearbox-parts.example': { TXT: ['v=spf1 ipv4:203.0.113.40 include:_spf.backupmailer.example ~all'] },
      '_spf.backupmailer.example': { TXT: ['v=spf1 ip4:192.0.2.80 -all'] },
      '_dmarc.gearbox-parts.example': { TXT: ['v=DMARC1; p=none; rua=mailto:ray@gearbox-parts.example'] },
    },
    scenario: {
      mailFrom: 'receipts@gearbox-parts.example',
      from: 'Gearbox Parts <receipts@gearbox-parts.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Receipt for order GBP-20481',
      body: 'Thanks for your order!\nOrder GBP-20481: brake pads (front), qty 1 — $64.90.\nGearbox Parts\n',
      ip: '203.0.113.40',
      helo: 'mail.gearbox-parts.example',
      bulk: false,
    },
    dmarcReports: [
      {
        filename: 'microsoft-2026-08-12.xml',
        org: 'Outlook.com',
        email: 'dmarcreport@microsoft.com',
        reportId: 'a1c74b02-9931-44db-a2c0-gearbox',
        domain: 'gearbox-parts.example',
        p: 'none',
        beginIso: AUG(12),
        endIso: AUG(13),
        rows: [
          {
            sourceIp: '203.0.113.40',
            count: 187,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'gearbox-parts.example',
            authSpf: [{ domain: 'gearbox-parts.example', result: 'permerror' }],
          },
        ],
      },
    ],
    defects: ['SPF_SYNTAX_ERROR', 'DKIM_MISSING'],
    explanation:
      'The retyped SPF record reads "ipv4:203.0.113.40" — but the RFC 7208 mechanism is named "ip4", not "ipv4". An unknown mechanism name is a syntax error, so evaluation aborts with permerror for every message. With no DKIM signing configured either, nothing can authenticate. Fix: correct the mechanism name to ip4 (and enable DKIM signing as a resilience layer).',
    fixedZone: {
      ...espZone,
      'gearbox-parts.example': { TXT: ['v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all'] },
      '_spf.backupmailer.example': { TXT: ['v=spf1 ip4:192.0.2.80 -all'] },
      '_dmarc.gearbox-parts.example': { TXT: ['v=DMARC1; p=none; rua=mailto:ray@gearbox-parts.example'] },
      'gb1._domainkey.gearbox-parts.example': { TXT: [dk('gb1')] },
    },
    fixedScenario: {
      mailFrom: 'receipts@gearbox-parts.example',
      from: 'Gearbox Parts <receipts@gearbox-parts.example>',
      to: 'customer@recipient-corp.example',
      subject: 'Receipt for order GBP-20481',
      body: 'Thanks for your order!\nOrder GBP-20481: brake pads (front), qty 1 — $64.90.\nGearbox Parts\n',
      ip: '203.0.113.40',
      helo: 'mail.gearbox-parts.example',
      dkim: [{ domain: 'gearbox-parts.example', selector: 'gb1', keyFile: keyFile('gb1') }],
      bulk: false,
    },
  },

  // ------------------------------------------------------------------ c10
  {
    id: 'c10-esp-migration',
    title: 'ESP migration: SPF still authorizes only the old provider, DKIM unaligned',
    keys: ['bw1', 'fw1'],
    ticket: `
# Ticket: product updates junked at Outlook after switching to Blastwave

**From:** Sam (growth engineer, Fernwave — team-analytics SaaS)

Last sprint we migrated all product email from MailRelay Pro to Blastwave for the
better API. Since the cutover, Outlook users barely receive us (junk folder), and
Gmail shows a question-mark avatar on our messages. Blastwave's checklist was
just "verify your domain" which we did — their dashboard shows the domain as
Verified with DKIM "active".

I diffed our DNS against the pre-migration backup and we never removed anything —
the old MailRelay include is still there, so I don't get how migration could break
SPF. Attached: current zone export, one junked message with full headers, and
this week's aggregate reports from Google and Microsoft.
`,
    zone: {
      ...espZone,
      'fernwave.example': { TXT: ['v=spf1 include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.fernwave.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@fernwave.example'] },
      'bw1._domainkey.blastwave.example': { TXT: [dk('bw1')] },
    },
    scenario: {
      mailFrom: 'updates@fernwave.example',
      from: 'Fernwave <updates@fernwave.example>',
      to: 'user@recipient-corp.example',
      subject: 'New: shared dashboards for your whole team',
      body: 'Shared dashboards just shipped.\nCreate one from any report and invite your team.\nThe Fernwave crew\n',
      ip: ESP2_IP,
      helo: 'mta.blastwave.example',
      dkim: [{ domain: 'blastwave.example', selector: 'bw1', keyFile: keyFile('bw1') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@fernwave.example>, <https://fernwave.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-14.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '5568392017465829103',
        domain: 'fernwave.example',
        p: 'quarantine',
        beginIso: AUG(14),
        endIso: AUG(15),
        rows: [
          {
            sourceIp: ESP2_IP,
            count: 9420,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'fernwave.example',
            authDkim: [{ domain: 'blastwave.example', selector: 'bw1', result: 'pass' }],
            authSpf: [{ domain: 'fernwave.example', result: 'softfail' }],
          },
        ],
      },
      {
        filename: 'microsoft-2026-08-14.xml',
        org: 'Outlook.com',
        email: 'dmarcreport@microsoft.com',
        reportId: 'e77d3c15-2209-49ab-b7d3-fernwave',
        domain: 'fernwave.example',
        p: 'quarantine',
        beginIso: AUG(14),
        endIso: AUG(15),
        rows: [
          {
            sourceIp: ESP2_IP,
            count: 3115,
            disposition: 'quarantine',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'fernwave.example',
            authDkim: [{ domain: 'blastwave.example', selector: 'bw1', result: 'pass' }],
            authSpf: [{ domain: 'fernwave.example', result: 'softfail' }],
          },
        ],
      },
    ],
    defects: ['SPF_MISSING_INCLUDE', 'DMARC_ALIGNMENT_DKIM'],
    explanation:
      'Nothing was removed — but nothing was added either. The SPF record still authorizes only the OLD provider (MailRelay Pro), so sends from Blastwave\'s IPs softfail SPF. Meanwhile Blastwave\'s default "domain verification" signs with d=blastwave.example, which does not align with fernwave.example. With neither mechanism aligned-passing, DMARC p=quarantine fails. Fix: add Blastwave to SPF and sign with an aligned fernwave.example DKIM key.',
    fixedZone: {
      ...espZone,
      'fernwave.example': { TXT: ['v=spf1 include:_spf.blastwave.example include:_spf.mailrelay-pro.example ~all'] },
      '_dmarc.fernwave.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@fernwave.example'] },
      'bw1._domainkey.blastwave.example': { TXT: [dk('bw1')] },
      'fw1._domainkey.fernwave.example': { TXT: [dk('fw1')] },
    },
    fixedScenario: {
      mailFrom: 'updates@fernwave.example',
      from: 'Fernwave <updates@fernwave.example>',
      to: 'user@recipient-corp.example',
      subject: 'New: shared dashboards for your whole team',
      body: 'Shared dashboards just shipped.\nCreate one from any report and invite your team.\nThe Fernwave crew\n',
      ip: ESP2_IP,
      helo: 'mta.blastwave.example',
      dkim: [
        { domain: 'fernwave.example', selector: 'fw1', keyFile: keyFile('fw1') },
        { domain: 'blastwave.example', selector: 'bw1', keyFile: keyFile('bw1') },
      ],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@fernwave.example>, <https://fernwave.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },

  // ------------------------------------------------------------------ c11
  {
    id: 'c11-forwarder-trap',
    title: 'HARD CASE: forwarded mail breaks SPF while DMARC still passes — nothing is broken',
    keys: ['pt1'],
    ticket: `
# Ticket: URGENT — our biggest client says ALL our receipts go to spam

**From:** Ivy (customer success lead, Papertrail — expense-receipt automation)

Our largest client (~30% of revenue) escalated today: their AP manager says every
receipt email from us lands in her spam folder, flagged "this message could not
be verified as coming from papertrail-receipts.example". She showed our CSM a
screenshot on a call and the banner is real.

Other clients report nothing unusual and our deliverability dashboard looks
normal, but leadership wants a fix TODAY given who this is. One possibly relevant
detail from the call: she reads everything in her personal mailbox because their
IT set up forwarding from the old corporate alumni-association address she's used
for years. I've attached our DNS export, the "show original" she sent us from her
mailbox, and this week's aggregate report. Tell us what to change and we'll change
it immediately.
`,
    zone: {
      ...espZone,
      'papertrail-receipts.example': { TXT: ['v=spf1 ip4:203.0.113.55 ~all'] },
      '_dmarc.papertrail-receipts.example': { TXT: ['v=DMARC1; p=quarantine; rua=mailto:dmarc@papertrail-receipts.example'] },
      'pt1._domainkey.papertrail-receipts.example': { TXT: [dk('pt1')] },
    },
    scenario: {
      mailFrom: 'receipts@papertrail-receipts.example',
      from: 'Papertrail <receipts@papertrail-receipts.example>',
      to: 'ap-manager@recipient-corp.example',
      subject: 'Receipt bundle for week 33 — 47 documents processed',
      body: 'Hi,\nYour weekly receipt bundle is ready: 47 documents processed, 3 need review.\nOpen your dashboard to approve.\nPapertrail\n',
      ip: '203.0.113.77',
      helo: 'fwd1.alumnimail-forwarding.example',
      dkim: [{ domain: 'papertrail-receipts.example', selector: 'pt1', keyFile: keyFile('pt1') }],
      bulk: false,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-14.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '1029384756102938475',
        domain: 'papertrail-receipts.example',
        p: 'quarantine',
        beginIso: AUG(14),
        endIso: AUG(15),
        rows: [
          {
            sourceIp: '203.0.113.55',
            count: 5230,
            disposition: 'none',
            dkim: 'pass',
            spf: 'pass',
            headerFrom: 'papertrail-receipts.example',
            authDkim: [{ domain: 'papertrail-receipts.example', selector: 'pt1', result: 'pass' }],
            authSpf: [{ domain: 'papertrail-receipts.example', result: 'pass' }],
          },
          {
            sourceIp: '203.0.113.77',
            count: 42,
            disposition: 'none',
            dkim: 'pass',
            spf: 'fail',
            headerFrom: 'papertrail-receipts.example',
            authDkim: [{ domain: 'papertrail-receipts.example', selector: 'pt1', result: 'pass' }],
            authSpf: [{ domain: 'papertrail-receipts.example', result: 'softfail' }],
          },
        ],
      },
    ],
    defects: ['NONE'],
    explanation:
      'The sender\'s configuration is healthy: direct mail passes SPF, DKIM, and DMARC (the aggregate report\'s main row is all-pass). The one affected reader receives mail through an alumni-address forwarder (203.0.113.77): forwarding re-delivers from an IP not in Papertrail\'s SPF, so SPF softfails at the final hop — but the DKIM signature survives forwarding and keeps DMARC passing. Nothing on the sender side should change; in particular, adding the forwarder\'s IP to SPF would authorize infrastructure the sender does not control. The right move is explaining the forwarding situation to the client (spam-folder training / whitelisting at the mailbox, or ARC-aware forwarding), not DNS changes.',
    greenConditions: { requireNoChanges: true },
  },

  // ------------------------------------------------------------------ c12
  {
    id: 'c12-agency-pileup',
    title: 'Kitchen sink: SPF lookup blowout + stale DKIM key + no unsubscribe headers',
    keys: ['vm1-new', 'vm1-old'],
    ticket: `
# Ticket: complete deliverability collapse before our biggest launch

**From:** Noor (ecommerce director, VelvetMode — fashion brand)

Our fall-collection launch is in 12 days and email is currently unusable: Gmail
spam-folders nearly everything, Yahoo is worse, and yesterday MailRelay Pro's
dashboard started showing an amber "authentication degraded" warning it refuses
to explain.

History you should know: we've been through three marketing agencies in two
years. Each one added their favorite tools to our DNS (I count includes for at
least five services, some of which we cancelled), the last agency "rotated
credentials" during offboarding in July, and somewhere along the way our
templates got rebuilt from scratch. I honestly no longer know what in our DNS is
load-bearing. Attached: full zone export, a captured campaign email, and the two
most recent aggregate reports. We need a prioritized list of what is actually
broken and the exact fixes — assume nothing about what any agency told us.
`,
    zone: {
      ...espZone,
      'velvetmode.example': {
        TXT: [
          'v=spf1 include:_spf.adtrackly.example include:_spf.popupgenie.example include:_spf.surveysnap.example include:_spf.chatnudge.example include:_spf.mailrelay-pro.example ~all',
        ],
      },
      '_spf.adtrackly.example': { TXT: ['v=spf1 include:na.adtrackly.example include:eu.adtrackly.example include:ap.adtrackly.example -all'] },
      'na.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.90 -all'] },
      'eu.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.91 -all'] },
      'ap.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.94 -all'] },
      '_spf.popupgenie.example': { TXT: ['v=spf1 include:send.popupgenie.example -all'] },
      'send.popupgenie.example': { TXT: ['v=spf1 ip4:192.0.2.92 -all'] },
      '_spf.surveysnap.example': { TXT: ['v=spf1 ip4:192.0.2.60 -all'] },
      '_spf.chatnudge.example': { TXT: ['v=spf1 include:mail.chatnudge.example include:backup.chatnudge.example -all'] },
      'mail.chatnudge.example': { TXT: ['v=spf1 ip4:192.0.2.93 -all'] },
      'backup.chatnudge.example': { TXT: ['v=spf1 ip4:192.0.2.95 -all'] },
      '_dmarc.velvetmode.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@velvetmode.example'] },
      'vm1._domainkey.velvetmode.example': { TXT: [dk('vm1-old')] },
    },
    scenario: {
      mailFrom: 'style@velvetmode.example',
      from: 'VelvetMode <style@velvetmode.example>',
      to: 'customer@recipient-corp.example',
      subject: 'First look: the fall collection drops next week',
      body: 'The fall collection lands next Thursday.\nVIP early access opens 24 hours before.\nVelvetMode\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'velvetmode.example', selector: 'vm1', keyFile: keyFile('vm1-new') }],
      bulk: true,
    },
    dmarcReports: [
      {
        filename: 'google-2026-08-13.xml',
        org: 'google.com',
        email: 'noreply-dmarc-support@google.com',
        reportId: '8845102938475610293',
        domain: 'velvetmode.example',
        p: 'none',
        beginIso: AUG(13),
        endIso: AUG(14),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 21480,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'velvetmode.example',
            authDkim: [{ domain: 'velvetmode.example', selector: 'vm1', result: 'fail' }],
            authSpf: [{ domain: 'velvetmode.example', result: 'permerror' }],
          },
        ],
      },
      {
        filename: 'yahoo-2026-08-13.xml',
        org: 'Yahoo',
        email: 'dmarchelp@yahooinc.com',
        reportId: '1755108000.664201',
        domain: 'velvetmode.example',
        p: 'none',
        beginIso: AUG(13),
        endIso: AUG(14),
        rows: [
          {
            sourceIp: ESP1_IP,
            count: 6034,
            disposition: 'none',
            dkim: 'fail',
            spf: 'fail',
            headerFrom: 'velvetmode.example',
            authDkim: [{ domain: 'velvetmode.example', selector: 'vm1', result: 'fail' }],
            authSpf: [{ domain: 'velvetmode.example', result: 'permerror' }],
          },
        ],
      },
    ],
    defects: ['SPF_LOOKUP_LIMIT', 'DKIM_KEY_MISMATCH', 'LIST_UNSUB_MISSING'],
    explanation:
      'Three independent defects compound: (1) five top-level includes plus six nested ones need 11 DNS lookups, so SPF permerrors; (2) the offboarding agency\'s July "credential rotation" regenerated the DKIM keypair in the ESP but never updated DNS, so signatures fail against the stale vm1 public key; (3) the rebuilt templates dropped the List-Unsubscribe headers entirely, violating bulk-sender requirements. Fix: flatten SPF below 10 lookups (dropping cancelled services), publish the current vm1 public key, and restore RFC 8058 unsubscribe headers.',
    fixedZone: {
      ...espZone,
      'velvetmode.example': {
        TXT: [`v=spf1 ip4:${ESP1_IP} include:_spf.surveysnap.example ~all`],
      },
      '_spf.adtrackly.example': { TXT: ['v=spf1 include:na.adtrackly.example include:eu.adtrackly.example include:ap.adtrackly.example -all'] },
      'na.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.90 -all'] },
      'eu.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.91 -all'] },
      'ap.adtrackly.example': { TXT: ['v=spf1 ip4:192.0.2.94 -all'] },
      '_spf.popupgenie.example': { TXT: ['v=spf1 include:send.popupgenie.example -all'] },
      'send.popupgenie.example': { TXT: ['v=spf1 ip4:192.0.2.92 -all'] },
      '_spf.surveysnap.example': { TXT: ['v=spf1 ip4:192.0.2.60 -all'] },
      '_spf.chatnudge.example': { TXT: ['v=spf1 include:mail.chatnudge.example include:backup.chatnudge.example -all'] },
      'mail.chatnudge.example': { TXT: ['v=spf1 ip4:192.0.2.93 -all'] },
      'backup.chatnudge.example': { TXT: ['v=spf1 ip4:192.0.2.95 -all'] },
      '_dmarc.velvetmode.example': { TXT: ['v=DMARC1; p=none; rua=mailto:dmarc@velvetmode.example'] },
      'vm1._domainkey.velvetmode.example': { TXT: [dk('vm1-new')] },
    },
    fixedScenario: {
      mailFrom: 'style@velvetmode.example',
      from: 'VelvetMode <style@velvetmode.example>',
      to: 'customer@recipient-corp.example',
      subject: 'First look: the fall collection drops next week',
      body: 'The fall collection lands next Thursday.\nVIP early access opens 24 hours before.\nVelvetMode\n',
      ip: ESP1_IP,
      helo: 'mta1.mailrelay-pro.example',
      dkim: [{ domain: 'velvetmode.example', selector: 'vm1', keyFile: keyFile('vm1-new') }],
      extraHeaders: {
        'List-Unsubscribe': '<mailto:unsub@velvetmode.example>, <https://velvetmode.example/unsub>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      bulk: true,
    },
  },
];
