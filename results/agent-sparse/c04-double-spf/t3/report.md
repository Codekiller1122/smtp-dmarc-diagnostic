# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause 1 — SPF broken by the SurveySnap DNS record (fixed).**
SurveySnap's onboarding had you publish a brand-new `v=spf1` TXT record at your domain root instead of adding an `include:` into your existing MailRelay SPF record. DNS allows only one SPF record per name — with two present, every mailbox provider's SPF check returns `permerror` (hard failure), which is exactly the "temporarily rate limited due to sender reputation" pattern Gmail shows for authentication problems it can't cleanly evaluate. Your designer's MailRelay DKIM test wouldn't have caught this since it only checks DKIM, not SPF.
*Fix applied:* replaced the two records with a single merged one — `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all` — and confirmed SPF now passes (only 2 DNS lookups used, well under the 10-lookup limit, so there's headroom for future integrations).

**Root cause 2 — missing one-click unsubscribe support (fixed).**
Your `List-Unsubscribe` header was present and pointed at a URL, but Gmail and Yahoo's bulk-sender rules require the RFC 8058 one-click mechanism specifically — a `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header alongside it. Without it, providers treat bulk mail as non-compliant, which pushes it toward Promotions/spam regardless of authentication status. This was a pre-existing gap independent of the "footer-only unsubscribe link" change legal made to the visible body text — that body text is unrelated to this header requirement, so no further legal-side change is needed here.
*Fix applied:* added the `List-Unsubscribe-Post` header to all outgoing bulk mail. Verified present and correct in a live test send.

**What was already healthy (no changes made):** DKIM signing (selector `li1`) was valid and aligned the entire time — the aggregate Google report confirms DKIM passed on 100% of the 17,250 messages sampled, which is also why DMARC was nominally passing throughout despite the SPF break. No spoofing of your domain was observed in that report, so your `p=none` DMARC policy isn't currently a risk; consider moving to `p=quarantine` once you've watched a couple of clean weeks of reports, but that's a hardening step, not a fix for this ticket.

**Verification:** `run_check_suite` now returns all-green (SPF pass, DKIM pass, DMARC pass with SPF *and* DKIM aligned, one-click unsubscribe present, single SPF record). A fresh test send confirms the same. Recommend re-pulling a Gmail Postmaster Tools / aggregate report in ~1 week to confirm the deferral rate drops and Promotions placement improves now that both authentication and bulk-sender compliance are clean.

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
