# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your IT vendor's claim that the new disclaimer gateway is "transparent to email authentication" was incorrect. The appliance was inserting the "CONFIDENTIALITY NOTICE / attorney-client privilege" footer into the message body **after** your outbound server had already DKIM-signed it. DKIM signatures cover the message body via a hash — any edit made afterward, even appending a one-line footer, breaks that hash and causes DKIM to fail verification at the receiving side (Gmail/Outlook reported `dkim=neutral, body hash did not verify`).

Your SPF and DMARC records themselves were fine. But your outbound mail sends via your ESP's relay, so SPF only ever validates the ESP's own bounce domain (`bounce.mailrelay-pro.example`), not `claritylegal.example` — that's normal and by design. DMARC requires *either* SPF *or* DKIM to pass **and** be aligned to your domain. With DKIM broken by the footer injection, nothing aligned was left to pass, so DMARC fell back to your `p=quarantine` policy and every intake email you sent — confirmed by Google's aggregate report showing 412 messages, all quarantined, all with `dkim=fail` — landed in spam. This lines up exactly with the three-week window since the disclaimer rollout.

### What we verified

1. Sent a test intake email through your current pipeline and read back the receiving server's verdict: `dkim=neutral (body hash did not verify)`, `dmarc=fail`.
2. Cross-checked against Google's DMARC aggregate report: same failure pattern at volume (412 msgs, dkim=fail, disposition=quarantine).
3. Reconfigured the gateway so the disclaimer footer is inserted **before** DKIM signing instead of after.
4. Re-sent the test email: `dkim=pass`, `dmarc=pass`. Full deliverability check suite now reports all green.

### What changed

The gateway appliance's footer-insertion step now runs before your mail server DKIM-signs the message, so the footer is included in what gets signed and the signature verifies correctly on arrival.

### What to watch next

- Ask your IT vendor to confirm this ordering (sign-after-footer, not footer-after-sign) is preserved in any future appliance updates — this is the standard failure mode for "add a disclaimer" middleware and it's easy to regress.
- Keep an eye on your next few DMARC aggregate reports (weekly from Google/Outlook) to confirm `dkim=pass` at volume, not just in this one test.
- No changes were needed to your SPF or DMARC DNS records — they were already configured correctly.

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
