# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The SPF record at fernwave.example still only includes the old MailRelay range and was never updated to include Blastwave's sending IP (198.51.100.77), so SPF evaluates to softfail for all Blastwave-sent mail. Separately, Blastwave DKIM-signs as d=blastwave.example rather than fernwave.example, so even though the DKIM signature cryptographically verifies, it doesn't align with the From: header domain under DMARC. With both SPF and DKIM failing alignment, DMARC (p=quarantine) is disposing all mail to spam/junk — exactly what Outlook is doing, and Gmail's question-mark avatar is the classic 'unauthenticated sender' indicator.

**Defect codes:** `SPF_MISSING_INCLUDE`, `DMARC_ALIGNMENT_DKIM`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | fernwave.example |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain fernwave.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

## Changes applied (in the sandbox)

1. ✅ TXT at fernwave.example set to ["v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all"]
2. ✅ DKIM signing enabled for d=fernwave.example s=bw1; public key published at bw1._domainkey.fernwave.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | fernwave.example |
| DKIM | `pass` | d=fernwave.example s=bw1 (aligned) |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for fernwave.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) client-ip=198.51.100.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=SFXkOFYF;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
