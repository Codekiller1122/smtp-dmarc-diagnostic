# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

SPF and DKIM are both technically passing, but neither authenticated identity is in the same organizational domain as the visible From: header. The envelope sender (MAIL FROM) is bounce.mailrelay-pro.example and the DKIM signature is d=mailrelay-pro.example — both are the ESP's own domains, not novapay.example — so DMARC alignment fails on both checks even though the underlying SPF/DKIM checks pass, causing quarantine at Google and Yahoo. MailRelay's 'green' dashboard only reflects SPF/DKIM pass, not DMARC alignment, which is why it looked healthy while mail was actually failing DMARC at every relaxed-alignment recipient.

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

1. ✅ DKIM signing enabled for d=novapay.example s=mrp2026; public key published at mrp2026._domainkey.novapay.example
2. ✅ envelope MAIL FROM set to bounces@novapay.example
3. ✅ TXT at novapay.example set to ["v=spf1 include:mailrelay-pro.example ~all"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | novapay.example |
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

**Overall:** ❌ still failing: spf=permerror

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: permerror (mx.recipient-corp.example: permanent error in processing during lookup of bounces@novapay.example: no SPF records found for
 mailrelay-pro.example) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=aU6oC8yB;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=permerror (mx.recipient-corp.example: permanent error in processing during lookup of bounces@novapay.example: no SPF records found for
 mailrelay-pro.example) smtp.mailfrom=bounces@novapay.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
