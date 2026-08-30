# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your Blastwave migration broke DMARC in two independent ways, and either one alone would have been enough to sink deliverability:

1. **SPF never learned about Blastwave.** Your zone diff was right that nothing was *removed* — but nothing was *added* either. `fernwave.example`'s SPF record still only authorizes MailRelay Pro's IP. Blastwave sends from 198.51.100.77, which isn't listed anywhere in that chain, so SPF evaluated to `softfail` on every message.

2. **DKIM signs as Blastwave, not you.** Blastwave's dashboard showing DKIM "active" is true but misleading — it's signing with `d=blastwave.example` (their own domain). That signature verifies cryptographically, but DMARC requires the *signing domain* to match your `From:` domain (fernwave.example), and it doesn't. So DKIM alignment failed too.

With both SPF and DKIM alignment failing, DMARC had nothing to pass, and your policy (`p=quarantine`) sent everything to the junk folder at Outlook and stripped the sender-verification badge at Gmail.

The DMARC aggregate reports from Google and Microsoft confirm this cleanly: every single reporting record in the window is from your own Blastwave IP (no third-party spoofing), all showing `dkim=pass` but unaligned and `spf=fail`, disposition `quarantine` — exactly this misconfiguration, at 100% volume.

### What was fixed (verified in the lab)

- Added `include:_spf.blastwave.example` to the `fernwave.example` SPF record (kept the MailRelay include alongside it, in case you still send anything through it). Verified: test send now returns `spf=pass`.
- Switched DKIM signing to `d=fernwave.example` (selector `bw1`), with the matching public key published at `bw1._domainkey.fernwave.example`. Verified: test send now returns `dkim=pass`, aligned.
- Full check suite now reports **all green**: DMARC passes via both aligned SPF and aligned DKIM, and your List-Unsubscribe / RFC 8058 one-click headers (already present from Blastwave) check out fine — no bulk-sender issues there.

### What to do next

- Apply the same two DNS changes in production: update the real `fernwave.example` SPF TXT record and confirm Blastwave's platform is configured to sign DKIM as `fernwave.example` (selector `bw1`) rather than their own domain — most ESPs call this "custom/branded DKIM" or "domain alignment," and it may need to be turned on explicitly in their dashboard rather than assumed from "DKIM active."
- Once live, pull fresh DMARC aggregate reports in 24–48h and confirm `dkim` and `spf` both show aligned `pass` for the Blastwave IP.
- Once you're confident production mail aligns cleanly, consider removing the now-unused MailRelay Pro SPF include to keep the record minimal.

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
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=f4hjKQ3g;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
