# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your DNS records (SPF, DKIM key, DMARC policy) were all correctly published — the vendor wasn't wrong about that part. The problem was in the *pipeline*, not the zone: the disclaimer appliance your IT vendor added three weeks ago inserts the "attorney-client privilege" footer into the message body **after** your outbound server DKIM-signs it. DKIM signatures cover the message body via a hash; adding even one character afterward makes that hash — and therefore the signature — invalid.

The appliance is not "transparent to authentication" as the vendor claimed. It is exactly the kind of middleware DMARC is designed to catch.

### What this caused

- Your envelope sender (return-path) is `bounces@bounce.mailrelay-pro.example`, which is expected for your ESP and never aligns with `claritylegal.example` under DMARC — that's normal and fine *as long as DKIM is passing*, because DKIM was your aligned, passing mechanism.
- Once the gateway broke the DKIM signature, **neither** authentication method aligned with your From domain. With your DMARC policy at `p=quarantine`, Gmail and Outlook did exactly what you told them to do: quarantine the mail. Your Google DMARC aggregate report for the period independently confirms this — 412 messages from your sending IP, all `dkim=fail`, all quarantined.

### What I changed

I reconfigured the gateway so the disclaimer is folded into the body **before** DKIM signing, not after. I verified this with a live test send and a full authentication check:

- DKIM: `neutral (body hash did not verify)` → `pass`
- DMARC: `fail` → `pass` (aligned via DKIM)
- Full deliverability check suite: all green, no remaining failures

### What to watch next

- Ask your IT vendor to confirm the appliance is configured to append (not prepend/re-inject) footers at the pre-signing stage of the pipeline going forward — if they ever re-point the disclaimer step to run after your outbound MTA signs mail, this will recur silently until the next DMARC aggregate report.
- Keep an eye on your DMARC aggregate reports for a week or two to confirm the `dkim=fail` volume from your own sending IP drops to zero.
- Nothing else needs to change: your SPF record, DKIM key, and DMARC policy were all sound and needed no edits.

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
