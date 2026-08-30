# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your DNS (SPF, DKIM, DMARC records) was fine — the vendor's "configured" report wasn't lying about that part. The problem was introduced exactly where you suspected: the new gateway appliance that stamps the attorney-client privilege footer onto outgoing mail.

That appliance was NOT transparent to authentication, despite what the vendor told you. It was inserting the footer text into the message body *after* your outbound server had already computed and attached the DKIM signature. DKIM signatures cryptographically cover the message body, so any edit made afterward — even appending a one-line disclaimer — breaks the signature. Every intake email was going out with a DKIM signature that no longer matched its own body.

Because your domain's SPF only ever authenticates your email service's own bounce address (a normal, expected setup — not itself a problem), DKIM was the *only* mechanism that could satisfy DMARC alignment for @claritylegal.example. Once the footer appliance broke DKIM, DMARC had nothing left to pass on, and your p=quarantine policy correctly did what you told it to do: routed the mail to spam/quarantine at Gmail and Outlook.

### What I verified

- Sent a test message through your exact pipeline and captured the receiving server's verdict: `dkim=neutral (body hash did not verify)` — the signature-vs-key math was fine, only the body no longer matched.
- Confirmed your DNS DKIM public key matches the private key your pipeline signs with (ruling out a stale/rotated key).
- Cross-checked against your Google DMARC aggregate report: 412 messages over the report window all show `dkim=fail` / disposition=quarantine, matching the timeline you described ("about three weeks ago").

### What I changed

Reconfigured the gateway so the confidentiality footer is added to the body *before* DKIM signs it, instead of after. Re-sent the test message: DKIM now passes and is aligned, DMARC passes, and the full deliverability check suite is all-green. No DNS records or keys needed to change.

### What to watch

- Ask your IT vendor to confirm the appliance is applied pre-signing in production the same way it is in this fix (not just in a test environment) — some gateway UIs default new footer rules back to a "post-relay" insertion point.
- Keep an eye on the next few days of Google/Microsoft aggregate DMARC reports to confirm the fail rate drops to zero across your full sending volume, not just this test.
- Your SPF record uses `~all` (softfail); that's not causing this issue, but if you ever want stricter enforcement, tightening it to `-all` is a separate, optional hardening step.

**Defect codes:** `DKIM_BODY_MODIFIED`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `neutral` | d=claritylegal.example s=cl1 (aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain claritylegal.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:claritylegal.example | ✅ | 1 SPF record at claritylegal.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ gateway reconfigured: footer now added before DKIM signing (folded into signed body)

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=claritylegal.example s=cl1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for claritylegal.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:claritylegal.example | ✅ | 1 SPF record at claritylegal.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@claritylegal.example header.s=cl1 header.a=rsa-sha256 header.b=WhzasYU7;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=claritylegal.example header.d=claritylegal.example
```

</details>
