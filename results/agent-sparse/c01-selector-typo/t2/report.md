# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: the DKIM record was never actually live in DNS.**

Both sides were half-right. MailRelay Pro *is* signing your outgoing mail with a DKIM signature for selector `bb1` — that part of their setup is correct. But the public key your agency was supposed to publish at `bb1._domainkey.bloom-botanicals.example` never resolved; the name simply didn't exist in DNS. So every receiving server saw a DKIM signature it had no key to check, which SpamAssassin/Gmail treat as `dkim=neutral (no key)` — effectively no valid DKIM at all.

Because your SPF record only authorizes MailRelay's own bounce domain (`bounce.mailrelay-pro.example`), not `bloom-botanicals.example`, SPF alone can never satisfy DMARC alignment for your domain — DKIM was always meant to be the mechanism that aligns. With DKIM unverifiable, DMARC had nothing to pass on, and your policy (`p=quarantine`) sent the mail straight to spam/quarantine at Gmail. Yesterday's DMARC aggregate report confirms this wasn't a one-off: 1,174 messages from your sending IP all failed the same way (`dkim=neutral`, disposition=quarantine).

**What I changed:** Published the actual public key that MailRelay's pipeline signs with at `bb1._domainkey.bloom-botanicals.example`.

**Verified:** A fresh test send now comes back `dkim=pass` (aligned) and `dmarc=pass`. The full deliverability check suite is all-green — SPF, DMARC record, List-Unsubscribe, and one-click unsubscribe were already fine and needed no changes.

**What to watch:** Give it a day and check your next Gmail DMARC aggregate report — you should see `dkim=pass`/disposition=none across the board. If your agency re-touches DNS in future, re-check `bb1._domainkey.bloom-botanicals.example` with `dig txt` after any change — this incident was purely a record that was never published, not a bad key.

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
