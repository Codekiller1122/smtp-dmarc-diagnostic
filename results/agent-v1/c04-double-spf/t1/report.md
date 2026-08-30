# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause 1 — SPF broken by the SurveySnap DNS change (this is almost certainly your Gmail deferrals/spam problem):**

When SurveySnap had you "add a DNS record," they had you publish a brand-new `v=spf1 ...` TXT record at the root of luxe-interiors.example, sitting alongside your existing MailRelay SPF record. Publishing two separate `v=spf1` records at the same name is invalid per the SPF spec — receivers are required to treat it as a permanent error (`permerror`), which is functionally the same as SPF failing outright, on *every single message*, not just survey mail.

Your designer's "DKIM passes fine" check was correct but incomplete — DKIM was never the problem, and because it happened to pass and align with your domain, DMARC itself still passed overall. But Gmail treats a hard SPF permerror as a signal against a domain's sending hygiene, and it lines up with the "temporarily rate limited due to sender reputation" deferrals and the Promotions/Spam placement you've seen since early August. Confirmed directly in your Google DMARC aggregate report: 17,250 messages that week all show `spf=permerror`.

**Fix applied:** merged the two records into the one SPF record you're supposed to have:
`v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all`
Re-tested: SPF now returns `pass`, and DMARC passes with both SPF and DKIM aligned.

**Root cause 2 — missing one-click unsubscribe:**
Your `List-Unsubscribe` header was present and pointed at a working link, but it was missing the `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header that Gmail/Yahoo require from bulk senders (RFC 8058). This is separate from the footer-text change legal asked for (that's the human-visible link in the body, which was already fine) — it's a machine-readable header your ESP wasn't sending.

**Fix applied:** added `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail. Re-verified via the check suite: one-click unsubscribe requirement now satisfied.

**Current state:** full check suite is all-green — SPF pass, DKIM pass, DMARC pass (aligned on both), List-Unsubscribe + one-click present.

**What to watch next:** if SurveySnap (or any future vendor) ever asks you to "add an SPF record" again, the correct action is always to *add an include to your existing record*, never publish a second `v=spf1` TXT record. Also worth asking SurveySnap to update their onboarding docs — this is a common footgun for their customers.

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
