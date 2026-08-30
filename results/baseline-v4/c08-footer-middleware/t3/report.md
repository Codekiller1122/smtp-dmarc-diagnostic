# Deliverability diagnosis — c08-footer-middleware

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The gateway appliance that adds the attorney-client disclaimer appends the footer text to the message body *after* DKIM signing occurs, so the signed body hash no longer matches the delivered body and DKIM verification fails at every receiving mailbox. Because the envelope-from (bounce.mailrelay-pro.example) is never SPF-aligned with claritylegal.example, DKIM was the only alignment path for DMARC, so this single broken signature causes DMARC to fail and the messages to be quarantined as spam at Gmail/Outlook. SPF, DKIM key publication, and DMARC policy are all otherwise correctly configured — the vendor's appliance is not 'transparent to authentication' as claimed; it mutates the body post-signature. The DNS-published DKIM key already matches what the pipeline signs with, confirming this is a body-modification issue, not a key or selector problem.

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
