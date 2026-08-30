# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Why your newsletter was going to Gmail spam

**Root cause:** a one-character DKIM selector mismatch, not a signing or DNS-record-format problem.

Your web agency and MailRelay Pro were both telling you the truth about their own piece — the DNS record was added exactly as given, and MailRelay's pipeline was signing every message. The mismatch was between the two: MailRelay signs outgoing mail with the selector **`bb1`** (letter b, letter b, digit **one**), but the DNS record the agency published was named **`bbl`** (letter b, letter b, letter **L**). Visually near-identical, but DNS treats them as completely different names — so when Gmail looked up the key MailRelay actually used, it found nothing (`dkim=neutral (no key)`).

Because your DMARC record has no aligned fallback (your envelope/return-path uses MailRelay's own bounce domain, which is normal for an ESP and fine as long as DKIM is aligned), a broken DKIM meant DMARC had nothing to pass on. Your policy is `p=quarantine`, so Gmail did exactly what you told it to do with unauthenticated mail from your domain: quarantined it (spam folder).

**Confirmed with evidence:**
- Your attached DMARC report (Aug 14) shows all 1,174 messages from your real sending IP failing DKIM at selector `bb1` and landing in quarantine — this was your own traffic, not spoofing.
- A live test send reproduced `dkim=neutral (no key)` / `dmarc=fail` before the fix.

**What was changed:**
- Published the DKIM public key under the selector your pipeline actually signs with (`bb1._domainkey.bloom-botanicals.example`), matching the key MailRelay already signs with. No changes to SPF, your DMARC policy, or unsubscribe headers were needed — a follow-up test send now shows `dkim=pass` and `dmarc=pass`, and the full check suite is all-green.

**Nothing else was wrong:** SPF, DMARC policy, and your List-Unsubscribe/one-click headers were already correctly configured for Gmail/Yahoo bulk-sender requirements.

**What to watch next:** give it a day, then check your next DMARC aggregate report to confirm `dkim=pass` across the board. You may also want to ask your agency to remove the old, now-unused `bbl._domainkey` TXT record to avoid future confusion — it's inert but worth tidying up.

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
