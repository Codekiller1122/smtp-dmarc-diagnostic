# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Two separate issues were both hitting your campaigns at once — that's why it looked confusing:

**1. SPF broke when SurveySnap was added (the real cause of the deferrals/rate-limiting).**
SurveySnap's onboarding had you publish a brand-new `v=spf1` TXT record at `luxe-interiors.example`, but you already had one for MailRelay. DNS now has two `v=spf1` records at the same name, and per the SPF spec that's an automatic hard failure (`permerror`) — mailbox providers can't evaluate it at all, and every message reported `spf=permerror` regardless of your MailRelay setup being correct. This lines up exactly with last week's Google DMARC report, which shows `spf=permerror` on 100% of your volume.

Why your DKIM test "passed fine" and didn't tip you off: your DKIM signature is valid and aligned, so DMARC still passed overall on the strength of DKIM alone. That masked the SPF permerror in casual checks, but Gmail's reputation/rate-limiting systems still see the SPF failure on every message, which matches the "temporarily rate limited due to sender reputation" symptom.

**Fix applied:** merged the two records into one — `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all` — so SurveySnap and MailRelay are both authorized under a single SPF record. Verified: SPF now passes and is aligned.

**2. Missing one-click unsubscribe header (separate, but also a bulk-sender requirement).**
Your messages carry `List-Unsubscribe` but not `List-Unsubscribe-Post`, so they don't meet Gmail/Yahoo's RFC 8058 one-click requirement for bulk senders — this is unrelated to the footer text change legal asked for (that text is just human-readable copy and isn't part of what Gmail checks), but it's a real, independent gap that contributes to bulk-sender friction/Promotions-and-spam placement.

**Fix applied:** added `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to outgoing mail. Verified: one-click unsubscribe now passes.

### Verified end state
A fresh test send now comes back fully clean: `spf=pass` (aligned), `dkim=pass` (aligned), `dmarc=pass`, and the full bulk-sender check suite is all-green.

### What to watch next
- Give it a few days for Gmail's reputation system to recover now that SPF is passing again — the rate-limiting should ease as clean-auth volume accumulates.
- If you onboard another third-party tool that asks you to "add an SPF record," add it as an `include:` inside your **existing** record instead of publishing a new `v=spf1` line — that's what caused this.
- Keep an eye on the next DMARC aggregate report to confirm `spf=permerror` has dropped to zero.

**Defect codes:** `SPF_MULTIPLE_RECORDS`, `ONE_CLICK_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | luxe-interiors.example |
| DKIM | `pass` | d=luxe-interiors.example s=li1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for luxe-interiors.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://luxe-interiors.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:luxe-interiors.example | ❌ | 2 v=spf1 TXT records at luxe-interiors.example — multiple records yield permerror (RFC 7208 §4.5) |

## Changes applied (in the sandbox)

1. ✅ TXT at luxe-interiors.example set to ["v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all"]
2. ✅ headers added: List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | luxe-interiors.example |
| DKIM | `pass` | d=luxe-interiors.example s=li1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for luxe-interiors.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://luxe-interiors.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:luxe-interiors.example | ✅ | 1 SPF record at luxe-interiors.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of campaigns@luxe-interiors.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@luxe-interiors.example header.s=li1 header.a=rsa-sha256 header.b=RVAibcyK;
 spf=pass (mx.recipient-corp.example: domain of campaigns@luxe-interiors.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=campaigns@luxe-interiors.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=luxe-interiors.example header.d=luxe-interiors.example
```

</details>
