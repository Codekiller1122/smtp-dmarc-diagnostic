# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Blastwave's sending IP (198.51.100.77) is not authorized by fernwave.example's SPF record — the old MailRelay include survived the migration, but no include/ip4 mechanism for Blastwave was ever added, so SPF returns softfail. Separately, DKIM is passing but signs as d=blastwave.example (the ESP's own domain) instead of fernwave.example, so it never achieves DMARC alignment with the From header. With both identifiers unaligned/failing, DMARC evaluates to fail and Outlook/Google apply the published p=quarantine policy, explaining the junking and the unverified-sender icon in Gmail. Domain 'verification' and 'DKIM active' in Blastwave's dashboard only confirm the key is published and passing DKIM in isolation — they say nothing about SPF authorization or DMARC alignment.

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
2. ✅ DKIM signing enabled for d=fernwave.example s=bw1; public key published at bw1._domainkey.fernwave.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | fernwave.example |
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

**Overall:** ❌ still failing: spf=permerror

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: permerror (mx.recipient-corp.example: permanent error in processing during lookup of updates@fernwave.example: no SPF records found for
 _spf.mailrelay.example) client-ip=198.51.100.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b="b+xgCp/R";
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=permerror (mx.recipient-corp.example: permanent error in processing during lookup of updates@fernwave.example: no SPF records found for
 _spf.mailrelay.example) smtp.mailfrom=updates@fernwave.example smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
