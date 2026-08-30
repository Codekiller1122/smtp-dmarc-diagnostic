# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The SPF record at fernwave.example only authorizes the old MailRelay Pro IP range (via include:_spf.mailrelay-pro.example); it was never updated to also authorize Blastwave's sending IP (198.51.100.77), so SPF fails/softfails for all Blastwave-sent mail. Since Blastwave signs DKIM as d=blastwave.example (unaligned with the fernwave.example From header), and the envelope MAIL FROM is fernwave.example itself (which would align if SPF passed), the missing SPF authorization is the sole reason DMARC fails on every message — matching the softfail/fail seen in both the Google and Microsoft aggregate reports and explaining the Outlook quarantine and Gmail question-mark treatment. DKIM signing, key publication, and List-Unsubscribe headers are all correctly configured and are not contributing to the problem.

**Defect codes:** `SPF_MISSING_INCLUDE`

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

1. ✅ TXT at fernwave.example set to ["v=spf1 include:_spf.blastwave.example ~all"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | fernwave.example |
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
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
