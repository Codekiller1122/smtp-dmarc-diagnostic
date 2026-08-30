# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

1. **SPF permanent error (the main cause of the Gmail deferrals).** When SurveySnap's onboarding told you to "add a DNS record," it had you publish a brand-new `v=spf1` TXT record at `luxe-interiors.example` rather than adding an `include:` to your existing one. RFC 7208 only allows a single SPF record per domain — with two present, every recipient's SPF check returns `permerror` instead of pass or fail. Your designer's MailRelay test only checks DKIM, so it never surfaced this. DKIM alignment happened to keep DMARC passing overall, but the SPF permerror is exactly the kind of authentication noise that tips Gmail's reputation scoring toward "temporarily rate limited" and Promotions/Spam placement at your volume (~120k/week).
   - **Fix applied:** merged the two records into one: `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all`. Verified: SPF now returns `pass`.

2. **Missing one-click unsubscribe.** Legal's footer-text change left your `List-Unsubscribe` header in place, but it was never paired with the RFC 8058 `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header. Gmail and Yahoo require *both* for bulk senders (≥5k/day, which you are) — without one-click support, this counts against you the same way missing unsubscribe entirely does.
   - **Fix applied:** pipeline now adds `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail. Verified: check suite's ONE_CLICK_UNSUBSCRIBE rule now passes.

### What's healthy (left alone)
- DKIM signing (selector `li1`) is valid and aligned — key in DNS matches the signing key, body hash checks out.
- DMARC record is published (`p=none`) and your last Google aggregate report shows no evidence of third-party spoofing, so no policy change is warranted right now.
- The footer unsubscribe *link text* itself is fine — it wasn't the defect, the missing header pairing was.

### What to watch next
- Re-pull a DMARC aggregate report after a few days of clean SPF passes to confirm Gmail is aligning on both SPF and DKIM now.
- If SurveySnap (or any future vendor) asks you to "add an SPF record" again, add it as an `include:` inside your one existing record — never as a second `v=spf1` TXT.
- Monitor Postmaster Tools spam-rate for this domain over the next 1–2 weeks; both fixes should reduce deferrals and Promotions/Spam placement, but reputation recovery isn't instant.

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
