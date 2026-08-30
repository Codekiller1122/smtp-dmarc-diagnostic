# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: a one-character DKIM selector typo, not a signing failure.**

Both your agency and MailRelay Pro were partly right, and both missed the actual bug:

- MailRelay Pro's pipeline *is* signing every message correctly with selector `bb1` (digit one), key intact.
- Your agency *did* publish a DKIM TXT record with the right key content — but under the name `bbl._domainkey.bloom-botanicals.example` (lower-case **L**), a one-character look-alike of the selector MailRelay actually uses. DNS treats those as two completely different names, so the selector your mail is actually signed with had **no key published at all**.

Effect: every outgoing campaign verified as `dkim=neutral (no key)`. Since SPF only ever authenticates MailRelay's own bounce domain (`bounce.mailrelay-pro.example`), not `bloom-botanicals.example`, there was no aligned pass left for DMARC, so DMARC failed and your `p=quarantine` policy sent everything to spam — confirmed independently by Gmail's DMARC aggregate report (1,174 messages, all `dkim=neutral`/`dmarc=fail`/quarantined) over the same window.

**What I changed:** published the correct public key under the correct selector name, `bb1._domainkey.bloom-botanicals.example` (the stale `bbl` record can be deleted later at your convenience — it's unused and harmless).

**Verified:** a fresh test send now authenticates as `dkim=pass` (aligned) and `dmarc=pass`. Full check suite is all-green: DMARC record present, an aligned mechanism passes, and your List-Unsubscribe / RFC 8058 one-click headers were already correctly configured, so no changes were needed there.

**What to watch:** pull a new Gmail DMARC aggregate report in a few days to confirm the fleet-wide pass rate climbs to ~100%. If you or the agency ever rotate DKIM keys again, double check selector names character-by-character (or copy-paste, don't retype) — `l` vs `1` and `O` vs `0` are the usual culprits.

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
