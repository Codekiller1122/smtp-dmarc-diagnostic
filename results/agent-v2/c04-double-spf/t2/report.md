# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Two unrelated issues were compounding, both traceable to the two changes you mentioned:

**1. SPF broke completely when SurveySnap was added.** Their onboarding instructions had you publish a *new* `v=spf1` TXT record instead of adding an `include:` to your existing one. DNS only allows one SPF record per domain — with two present, every mail server doing SPF evaluation hits a hard error (`permerror`) and treats it as if SPF weren't authorized at all. This hit **100% of your campaign volume**, including mail sent from your own legitimate MailRelay servers, not just SurveySnap's mail. Google's own aggregate report for last week shows exactly this: 17,250 messages from your MailRelay IP with `spf=permerror`.

Your designer's "DKIM test passes" was correct but incomplete — DKIM was never broken, and DKIM is what kept DMARC passing at all (since your DMARC record permits either SPF or DKIM alignment). Without that DKIM pass acting as a safety net, this would have been outright DMARC failures, not just reputation damage.

**2. The footer/legal change dropped one-click unsubscribe support.** Your `List-Unsubscribe` header itself was still present and pointing at your preferences page, but Gmail and Yahoo require the companion `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header for any bulk sender (you're well over their ~5k/day threshold at 120k/week). Missing it is treated as a bulk-sender compliance failure independent of authentication, and is a direct contributor to Promotions/spam foldering.

### What was fixed (in the lab; pending your review to apply for real)
- Replaced the two SPF records with one merged record: `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all`
- Added the `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header to outgoing bulk mail

### Verified
Re-sent a test campaign message through the pipeline after both fixes: SPF now passes and aligns, DMARC passes on both SPF and DKIM alignment, and the full bulk-sender check suite (`run_check_suite`) reports all green.

### What to watch next
- Any *future* ESP or tool you onboard that asks you to "add an SPF TXT record" — always merge it into the existing record as an `include:`, never publish a second `v=spf1` line. This is the single most common cause of this exact failure mode.
- Your DMARC policy is still `p=none` (monitor-only). Nothing in this week's report shows third-party spoofing, so that's not urgent, but once you're comfortable with alignment staying clean you may want to move toward `p=quarantine` for stronger protection.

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
