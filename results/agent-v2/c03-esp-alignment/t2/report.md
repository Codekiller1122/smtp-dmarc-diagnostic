# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: authentication was passing, alignment was not

Your MailRelay Pro dashboard wasn't wrong — SPF and DKIM really were passing on every send. The problem is DMARC doesn't just check "did SPF/DKIM pass," it checks whether the *domain* that passed matches the domain in your From: address (novapay.example). In your default setup, neither one did:

- **SPF** was checked against `bounces@bounce.mailrelay-pro.example` (MailRelay's own bounce domain) — it passed, but for `mailrelay-pro.example`, not `novapay.example`.
- **DKIM** was signed as `d=mailrelay-pro.example` (MailRelay's own signing domain) — it passed, but again for `mailrelay-pro.example`, not `novapay.example`.

With zero aligned mechanisms, DMARC failed on 100% of mail and your `p=quarantine` policy sent every message to the spam/quarantine folder at any provider that enforces DMARC (Google Workspace, Yahoo). This is confirmed directly in your own aggregate reports: 26,310 Gmail messages and 8,115 Yahoo messages in the sample window, all from your legitimate sending IP (198.51.100.10), all recorded as DMARC failures despite the underlying SPF/DKIM checks passing. There's no evidence of a third party spoofing you or a forwarder mangling headers — this was a pure alignment misconfiguration on genuine mail.

Your own `novapay.example` SPF record (with the MailRelay include) was actually correct and unused — it never applied because your envelope sender was on MailRelay's bounce subdomain, not yours.

### What I changed (verified in the lab)

1. **Envelope sender (MAIL FROM)**: switched from `bounces@bounce.mailrelay-pro.example` to `bounces@novapay.example`, so SPF is now evaluated against your own domain's SPF record (which already authorized MailRelay's sending IP).
2. **DKIM signing**: switched from `d=mailrelay-pro.example` to `d=novapay.example` (same selector, fresh keypair published at `mrp2026._domainkey.novapay.example`).

After both changes, a test send came back `dmarc=pass`, aligned on both SPF and DKIM, and the full check suite is all-green (auth alignment, DMARC record, List-Unsubscribe, and one-click unsubscribe all pass — your bulk-sender headers were already correctly configured).

### What to watch next

- Ask MailRelay Pro to confirm their platform will keep signing/returning mail as `novapay.example` going forward — some ESPs revert custom domain settings on plan changes or re-onboarding.
- Keep monitoring your DMARC aggregate reports for a few days; you should now see `dkim=pass`/`spf=pass` at the alignment layer for the full 198.51.100.10 volume.
- The old `mailrelay-pro.example` DKIM key is still valid and signing in parallel per the current pipeline state — harmless, but confirm with MailRelay whether that's expected or worth retiring once the new domain-aligned key is confirmed stable.

**Defect codes:** `DMARC_ALIGNMENT_SPF`, `DMARC_ALIGNMENT_DKIM`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=mailrelay-pro.example s=mrp2026 (not aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain novapay.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@novapay.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:novapay.example | ✅ | 1 SPF record at novapay.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ envelope MAIL FROM set to bounces@novapay.example
2. ✅ DKIM signing enabled for d=novapay.example s=mrp2026; public key published at mrp2026._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | novapay.example |
| DKIM | `pass` | d=novapay.example s=mrp2026 (aligned) |
| DKIM | `pass` | d=mailrelay-pro.example s=mrp2026 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for novapay.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@novapay.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:novapay.example | ✅ | 1 SPF record at novapay.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=hZtjCzfS;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=bounces@novapay.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
