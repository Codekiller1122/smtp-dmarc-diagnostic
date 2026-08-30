# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your DNS (SPF, DKIM, DMARC records) was and is correctly configured — that part of the vendor's report was accurate. The problem is upstream of DNS: the disclaimer appliance the IT vendor turned on three weeks ago inserts the "attorney-client privilege" footer into the message body **after** your outbound server has already DKIM-signed it. DKIM signatures cover the message body, so any change made after signing invalidates it. The appliance is "transparent" in the sense that it doesn't touch headers or reroute mail — but it does modify the one thing DKIM is designed to protect.

The practical effect: Gmail and Outlook saw a broken DKIM signature (`dkim=neutral, body hash did not verify`) on every intake email. Since your envelope-sender domain (the ESP's bounce address) never aligns with `claritylegal.example` by design — that's normal and not itself a problem — DKIM was your *only* path to an aligned DMARC pass. With DKIM broken, DMARC failed on every message, and your policy (`p=quarantine`) sent every one of those emails to spam. Your own DMARC aggregate report from Google shows this happening at volume (412 messages, all `dkim=fail`, all quarantined) — and shows no sign of anyone spoofing your domain, so this is entirely self-inflicted by the footer timing.

### What I verified

1. Sent a test intake email through the lab pipeline in the as-reported state: confirmed `dkim=neutral (body hash did not verify)` and `dmarc=fail (p=QUARANTINE)`.
2. Confirmed the DKIM selector `cl1` and public key in DNS exactly match what the pipeline signs with — ruling out a key-rotation or missing-selector problem.
3. Confirmed the DMARC aggregate report corroborates the same failure pattern at scale from your own sending IP, with no third-party spoofing.

### What was changed

Reconfigured the gateway so the disclaimer footer is inserted **before** DKIM signing, i.e. it's folded into the content that gets signed instead of tacked on afterward.

### Confirmed fixed

Re-sent the test email: `dkim=pass`, `dmarc=pass (p=QUARANTINE)`, and the full deliverability check suite now reports all-green with no remaining failures.

### What to tell the IT vendor

Ask them to move the disclaimer/footer injection step to before the DKIM-signing step in the appliance's mail flow (or sign after the appliance, if that's easier for them to configure). Any similar gateway (encryption banners, legal footers, tracking pixels) must sit before signing, not after — this is a general rule, not specific to this one footer.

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
