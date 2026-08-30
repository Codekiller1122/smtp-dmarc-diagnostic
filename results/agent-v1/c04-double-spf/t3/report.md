# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

**1. Duplicate SPF record (root cause of the SPF failures).**
When SurveySnap's onboarding told you to "add a DNS record," it meant add their `include` to your existing SPF record — instead, a second standalone `v=spf1 TXT` record was published alongside your original one. Per RFC 7208, publishing more than one `v=spf1` record at the same name is a hard **permerror**, which most receivers (Gmail included) treat as effectively a failure. This lines up exactly with what your own Google DMARC aggregate report showed: `spf=permerror` on 100% of the ~17k messages in that report. Your DKIM was passing and aligned the whole time, which is why DMARC still showed `pass` overall (not spoofing) — but the broken SPF signal itself is a reputation/deliverability hit at Gmail even when DMARC passes via DKIM, and it's very likely a contributor to the "temporarily rate limited" deferrals.

**2. Missing one-click unsubscribe.**
Your `List-Unsubscribe` header was present, but it was missing the companion `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header required by RFC 8058. Google and Yahoo require true one-click unsubscribe support for bulk senders at your volume (~120k/week clears their threshold easily). This is very likely why more of what did deliver was landing in Promotions/Spam — it's an explicit bulk-sender requirement, separate from authentication.

Note: the "moved unsubscribe link into the footer text" change (legal's request) was not itself a problem — the header-based unsubscribe mechanism was untouched and still present; it just lacked the one-click flag.

### What I verified
- Queried live DNS and reproduced the exact permerror via a live test send before touching anything.
- Ran the full check suite: confirmed SPF permerror, one-click unsubscribe missing, DKIM/DMARC healthy and aligned.

### What I changed
- Merged the two SPF records at `luxe-interiors.example` into a single record authorizing both MailRelay and SurveySnap: `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all`.
- Added the `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header to outgoing mail.

### Confirmed fixed
Re-sent a test message and re-ran the check suite: SPF now passes and aligns, DKIM still passes and aligns, DMARC passes, one-click unsubscribe rule is satisfied, and the zone lint for duplicate SPF records is clear. All checks are green.

### What to watch next
- If you onboard another ESP/vendor in the future, always add their SPF requirement as an `include` inside your **one** existing SPF record — never as a second `v=spf1` record.
- Keep an eye on next week's Gmail/Yahoo aggregate reports to confirm `spf=pass` sticks at scale and watch the deferral rate — reputation recovery from repeated permerrors can lag a few days behind the fix.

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
