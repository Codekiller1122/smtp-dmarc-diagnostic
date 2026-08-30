# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your DKIM, SPF, and DMARC records were all correctly configured — the vendor's report calling them "configured" was accurate as far as it went. The actual break was in the disclaimer appliance itself, not your DNS.

That gateway appliance inserts the "attorney-client privilege" footer into the message **after** your outbound server already computed and signed the DKIM signature. DKIM signs the exact bytes of the message body; adding even one line afterward makes the signature's body-hash check fail. Gmail and Outlook then saw a message claiming to be DKIM-signed by claritylegal.example whose signature didn't verify, and — because your DMARC policy requires an aligned pass and your sending platform's return-path domain (bounce.mailrelay-pro.example) was never going to align with claritylegal.example on its own — DMARC had no passing leg left and quarantined the mail. This lines up exactly with your timeline: the appliance went live firm-wide about three weeks ago, and your own DMARC aggregate report from Google shows 412 messages from your legitimate sending IP being quarantined with `dkim=fail` in that window.

The vendor's "transparent to authentication" claim was incorrect for a DKIM setup — inserting content after signing is never transparent to DKIM, regardless of appliance vendor.

### What was verified

- Sent a test intake email through your exact pipeline configuration (same signing key, same footer-append step) and read back the real Authentication-Results: `dkim=neutral (body hash did not verify)`, `dmarc=fail`. This confirms it's a body modification issue, not a missing key or wrong selector — the DNS-published key matches the signing key byte-for-byte.
- Reconfigured the gateway so the disclaimer is folded into the message **before** signing instead of after.
- Re-sent the test message: `dkim=pass`, `dmarc=pass (p=QUARANTINE)`.
- Ran the full deliverability check suite: all authentication, provider bulk-sender, and zone checks are green.

### What to watch next

- Ask your managed-IT vendor to apply the same "append-before-sign" ordering on any other appliance in the path (e.g. a secondary archiving or DLP gateway), since this class of appliance is a common recurring cause of this exact symptom.
- Your SPF envelope-from is the ESP's own bounce domain (bounce.mailrelay-pro.example) — this is a normal ESP pattern and not a defect, since DKIM alignment now passes and DMARC only needs one aligned leg. No action needed there.
- Keep pulling weekly DMARC aggregate reports for a couple of cycles to confirm the `dkim=fail` volume drops to zero and quarantine dispositions clear.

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
