# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause
Your managed-IT vendor's gateway appliance was inserting the new attorney-client privilege disclaimer into the email body **after** DKIM signing had already occurred. DKIM signatures cryptographically cover the message body at signing time; appending anything afterward — even a small text footer — invalidates that signature. The appliance's claim that it's "transparent to email authentication" was incorrect for how it was configured.

The practical effect: every intake email had a broken DKIM signature. Your SPF record is fine, but it only authorizes your outbound relay's own bounce domain (`bounce.mailrelay-pro.example`), which is not the same domain as your `From:` address (`claritylegal.example`) — that's a normal, expected pattern for how your ESP sends mail on your behalf, and by itself it's not a problem. The problem is that with DKIM broken, there was no authentication method left that lined up with `claritylegal.example`, so DMARC failed on every message. Since your DMARC policy is `p=quarantine`, Gmail and Outlook did exactly what you told them to do with unauthenticated mail from your domain: send it to spam.

### What we verified
1. Sent a test message through your exact pipeline configuration and read the receiving server's verdicts: `dkim=neutral (body hash did not verify)` — confirming a body-hash mismatch, not a bad key or wrong selector (we confirmed separately that the DKIM public key published in your DNS matches the private key your pipeline signs with).
2. Confirmed in your DMARC aggregate report from Google that the one sending IP you actually use was hitting `dkim=fail` and getting quarantined on all 412 messages in the reporting window — no other IPs appear, so this is not third-party spoofing, it's your own legitimate mail failing.

### What we changed
Reconfigured the gateway so the disclaimer footer is folded into the message body **before** DKIM signing, instead of appended after. Re-sent the test message and re-ran the full check suite: DKIM now returns `pass` and is aligned with your From domain, DMARC returns `pass`, and the overall check suite is all-green with zero remaining failures.

### What to watch next
Ask your IT vendor to confirm the appliance change is applied at every gateway/relay node (not just the one exercised here), and consider asking your DMARC report provider (Google) to confirm `dkim=pass` shows up in the next aggregate report cycle (~24–72 hours) as a final real-world confirmation.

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
