# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your vendor's new disclaimer appliance inserts the "attorney-client privilege" footer into the message body **after** DKIM signing happens. DKIM signatures cover the message body at the time of signing — appending anything afterward, even one line of legal boilerplate, breaks the signature. The appliance is *not* actually transparent to authentication, despite what the vendor said.

Your SPF and DMARC records were both configured correctly and never needed to change. But your envelope/return-path domain (bounce.mailrelay-pro.example, from your outbound relay) doesn't match claritylegal.example, so SPF alone can never produce a DMARC-aligned pass for your domain — DKIM was the only mechanism carrying alignment. Once the footer broke DKIM, every message failed DMARC outright and was quarantined (spam) under your own p=quarantine policy at Gmail and Outlook, exactly matching the "intake emails going to spam" symptom and the timing of the disclaimer rollout three weeks ago.

### What I verified

1. Sent a test message through your current pipeline: DKIM came back `neutral (body hash did not verify)` and DMARC came back `fail`, reproducing the reported symptom.
2. Confirmed the DNS-published DKIM key for selector `cl1` matches the private key your pipeline signs with — ruling out a stale/rotated key or missing selector as the cause.
3. Cross-checked against your DMARC aggregate report: the only source IP reporting is your own legitimate sender (198.51.100.10), with 412 messages recorded as dkim=fail during the incident window — confirming this is your own mail failing, not spoofed traffic.

### What was changed

Reconfigured the gateway so the disclaimer footer is now added **before** DKIM signing, so it's included in what gets signed. Re-sent a test message afterward: DKIM now passes, DMARC now passes (aligned via DKIM), and the full deliverability check suite is all-green.

### What to watch next

- Ask your monthly report from any DMARC file to confirm dkim=pass / disposition=none returns to 100% within the next report cycle.
- If the vendor ever adds another gateway-side modification (tracking pixels, link rewriting, additional footers), make sure it's applied pre-signing too — anything inserted after your pipeline signs will reproduce this exact failure.
- Your current sending volume/pattern is not "bulk" by Gmail/Yahoo's definition, so List-Unsubscribe headers aren't required today — worth revisiting only if intake volume grows substantially.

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
