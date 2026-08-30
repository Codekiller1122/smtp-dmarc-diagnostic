# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

SPF and DKIM are both cryptographically valid, which is why MailRelay's dashboard shows green — but neither authenticated identifier is aligned with the header From domain (novapay.example). The envelope sender is bounces@bounce.mailrelay-pro.example (SPF passes for mailrelay-pro.example, not novapay.example) and the DKIM signature uses d=mailrelay-pro.example (also unaligned), so DMARC's relaxed alignment check fails on both mechanisms and Google/Yahoo quarantine the mail per your p=quarantine policy. Notably, novapay.example already has a correct SPF include for MailRelay published in DNS — it's just never used because the pipeline's MAIL FROM points at MailRelay's own bounce domain instead of a novapay.example subdomain.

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
2. ✅ DKIM signing enabled for d=novapay.example s=novapay2026; public key published at novapay2026._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | novapay.example |
| DKIM | `pass` | d=novapay.example s=novapay2026 (aligned) |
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
 dkim=pass header.i=@novapay.example header.s=novapay2026 header.a=rsa-sha256 header.b=Cyk9jsIQ;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=bounces@novapay.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
