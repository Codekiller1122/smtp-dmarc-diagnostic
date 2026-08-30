# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Gmail is authenticating your mail against the DMARC policy and failing both checks: SPF passes only for the ESP's own bounce domain (bounce.mailrelay-pro.example), which is never aligned with your From domain, and DKIM comes back 'neutral' because the agency's DNS change did not actually publish a usable TXT record at bb1._domainkey.bloom-botanicals.example — the selector the ESP is signing with has no key visible in DNS. Since DKIM is your aligned-by-design authentication path, this single missing/incorrect DNS record is the root cause of DMARC failing and mail being quarantined into spam. Once the correct public key is published at that selector, DKIM will align and pass, resolving the DMARC failure regardless of the bounce-domain SPF situation.

**Defect codes:** `DKIM_SELECTOR_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `neutral` | d=bloom-botanicals.example s=bb1 (aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain bloom-botanicals.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@bloom-botanicals.example>, <https://bloom-botanicals.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:bloom-botanicals.example | ✅ | 1 SPF record at bloom-botanicals.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ published the pipeline's current public key at bb1._domainkey.bloom-botanicals.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=bloom-botanicals.example s=bb1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for bloom-botanicals.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@bloom-botanicals.example>, <https://bloom-botanicals.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:bloom-botanicals.example | ✅ | 1 SPF record at bloom-botanicals.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@bloom-botanicals.example header.s=bb1 header.a=rsa-sha256 header.b=fYTBDYzi;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=bloom-botanicals.example header.d=bloom-botanicals.example
```

</details>
