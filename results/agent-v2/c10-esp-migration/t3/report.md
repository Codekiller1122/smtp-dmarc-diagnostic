# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Two separate gaps opened up in the Blastwave cutover, and both had to be fixed for mail to authenticate:

1. **SPF never learned about Blastwave.** Your zone still has the old MailRelay Pro include — you were right that nothing was removed — but nothing was ever *added* for Blastwave. Blastwave sends from `198.51.100.77`, which your SPF record didn't authorize, so SPF came back `softfail` on every message.
2. **DKIM signed as Blastwave's own domain, not yours.** Blastwave's "domain verified / DKIM active" dashboard status only confirms the signature is cryptographically valid — it does **not** mean the signature is *aligned* for DMARC. Your messages were signed `d=blastwave.example`, which can never align with your `From: fernwave.example` header no matter how healthy the key is.

DMARC requires SPF *or* DKIM to both pass **and** align with your From domain. Here neither did, so every message failed DMARC. Outlook quarantined it per your `p=quarantine` policy; Gmail's question-mark avatar is the same failure showing up as a missing verified-sender badge. The DMARC aggregate reports from Google and Microsoft confirm this at scale (12,535 messages combined, all from Blastwave's real IP, none from a third-party spoofer) and match this diagnosis exactly.

Your List-Unsubscribe / one-click headers were already correct — no action needed there.

### What was fixed (in this sandbox; awaiting your approval to apply for real)

- Updated `fernwave.example`'s SPF record to add `include:_spf.blastwave.example` alongside the existing MailRelay include:
  `v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all`
- Reconfigured the pipeline to DKIM-sign as `d=fernwave.example` (selector `bw1`) and published the matching public key at `bw1._domainkey.fernwave.example`, so DKIM now aligns with your From domain.

### Verified

Sent a fresh test message through the lab pipeline after each change. Final result: `spf=pass`, `dkim=pass` (aligned, `header.i=@fernwave.example`), `dmarc=pass`. The full check suite now reports all green.

### What to watch

- If MailRelay Pro is fully retired, you can drop its SPF include later — it's harmless today but is one more lookup against your budget.
- Blastwave still also signs its own `d=blastwave.example` signature alongside the new aligned one — that's fine, it's just extra and doesn't hurt.
- Ask Blastwave to confirm their dashboard's "verified" badge going forward reflects DMARC alignment, not just signature validity, so this doesn't recur on your next ESP change.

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
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=snEuIbRn;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
