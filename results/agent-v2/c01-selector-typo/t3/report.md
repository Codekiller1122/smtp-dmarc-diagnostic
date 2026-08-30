# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause:** A one-character typo in the DKIM DNS record name. Your agency published the key at `bbl._domainkey.bloom-botanicals.example` (ending in the letter "L"), but MailRelay Pro signs your mail with selector `bb1` (ending in the digit "1"). Those are two different DNS names, so every outgoing message was signed with a selector that had no matching public key in DNS — DKIM came back "neutral (no key)" on every send.

Because your DMARC record requires either an aligned SPF pass or an aligned DKIM pass, and your envelope/return-path domain (`bounce.mailrelay-pro.example`, MailRelay's own bounce domain) is never DMARC-aligned with `bloom-botanicals.example` by design, DKIM was the only mechanism that could carry alignment. With DKIM broken, DMARC failed outright and Gmail quarantined the campaigns — this is consistent with your Aug 14 DMARC aggregate report, which shows all 1,174 messages that week failing DKIM (selector bb1, result "neutral") and landing in quarantine.

This explains why both the agency and MailRelay each seemed right: the record existed (agency's claim) and signing was turned on (MailRelay's claim) — they just didn't reference the same selector.

**What I changed:** Published the correct public key for MailRelay Pro's current signing key at `bb1._domainkey.bloom-botanicals.example` (the selector your pipeline actually uses). No other DNS or pipeline settings were touched.

**Verified:** A fresh test send now returns `dkim=pass` (aligned) and `dmarc=pass`, and the full deliverability check suite is all-green, including the Google/Yahoo bulk-sender requirements (List-Unsubscribe with RFC 8058 one-click support, which was already correctly configured).

**What to watch:** Your next Gmail/Yahoo DMARC aggregate report (arrives daily) should show `dkim=pass` and `disposition=none` for traffic from 198.51.100.10. If your agency later rotates or re-adds DKIM records, double check digit "1" vs. letter "l" in the selector name — it's a very easy typo to reintroduce. The old, now-unused `bbl._domainkey` TXT record can be deleted at your convenience; it's inert but no longer needed.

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
