# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Blastwave's outbound IP (198.51.100.77) was never added to fernwave.example's SPF record, so SPF returns softfail for the new sending source even though the old MailRelay include is intact. More importantly, Blastwave signs DKIM as d=blastwave.example (its own sending domain) rather than d=fernwave.example, so even though the DKIM signature itself verifies, it doesn't align with the From: header domain. With neither SPF nor DKIM aligned, DMARC evaluates to fail and the p=quarantine policy sends everything to Outlook junk/Gmail low-trust handling. Fixing either identity to align would restore a DMARC pass, but both should be corrected for resilience.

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

1. ✅ TXT at fernwave.example set to ["v=spf1 include:_spf.mailrelay.example include:_spf.blastwave.example ~all"]
2. ✅ DKIM signing enabled for d=fernwave.example s=fw1; public key published at fw1._domainkey.fernwave.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | fernwave.example |
| DKIM | `pass` | d=fernwave.example s=fw1 (aligned) |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for fernwave.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

**Overall:** ❌ still failing: spf=permerror

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: permerror (mx.recipient-corp.example: permanent error in processing during lookup of updates@fernwave.example: no SPF records found for
 _spf.mailrelay.example) client-ip=198.51.100.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@fernwave.example header.s=fw1 header.a=rsa-sha256 header.b=MAaDYff8;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=permerror (mx.recipient-corp.example: permanent error in processing during lookup of updates@fernwave.example: no SPF records found for
 _spf.mailrelay.example) smtp.mailfrom=updates@fernwave.example smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
