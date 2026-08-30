# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

**1. SPF broken by the SurveySnap DNS change (root cause of the Gmail deferrals).**
When SurveySnap's onboarding had you "add a DNS record," it published a *second* `v=spf1` TXT record at `luxe-interiors.example` rather than adding an `include:` to your existing one. RFC 7208 only allows one SPF record per domain — with two present, every receiving server that evaluates SPF gets a hard `permerror`, regardless of who actually sent the mail. I confirmed this by querying your live DNS (two `v=spf1` TXT records returned) and by sending a test message through your pipeline, which came back `spf=permerror` on every attempt. This is very likely the main driver of Gmail's "temporarily rate limited due to sender reputation" deferrals and the Promotions/spam drift — Gmail treats a domain that can't pass basic authentication checks as lower-trust, even when DKIM is fine.

  *Fix applied:* replaced the two records with one combined record: `v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all`. Re-tested: SPF now passes (`spf=pass`), and DMARC is now aligned on both SPF and DKIM, not just DKIM.

**2. Missing one-click unsubscribe (RFC 8058) — a Gmail/Yahoo bulk-sender requirement.**
Your `List-Unsubscribe` header was still present and valid, but when legal moved the visible unsubscribe link into the footer text, the paired `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header was dropped from the sending pipeline. Google and Yahoo require *both* headers for bulk mail (≥5k/day) — without the `-Post` header, one-click support is considered absent, which is a separate ding against deliverability/reputation for bulk senders like you (~120k/week qualifies).

  *Fix applied:* added `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing messages. The footer text link is fine to keep for humans — it doesn't replace the machine-readable headers, so no further copy/legal change is needed.

### What's healthy (verified, left alone)
- DKIM signing (selector `li1`) passes and is aligned on every test send; the public key in DNS matches the signing key. Your designer's MailRelay DKIM test was correct.
- DMARC record is published (`p=none`) and now passes with both mechanisms aligned.
- Google's own aggregate report from before the fix corroborates the picture exactly: `dkim=pass` / `spf=permerror` on 17,250 messages from your MailRelay IP — no evidence of third-party spoofing.

### Post-fix verification
`run_check_suite` now reports **all green**: SPF pass, DKIM pass (aligned), DMARC pass (aligned on both), List-Unsubscribe present, one-click unsubscribe present, single SPF record.

### What to watch next
- Keep an eye on your next Gmail Postmaster Tools / DMARC aggregate report (about a week out) to confirm the permerror disappears fleet-wide and spam-rate/IP reputation recovers — SPF fixes typically take a few days to reflect in reputation scoring even after DNS propagates.
- If SurveySnap or any future vendor asks you to "add a DNS record" for SPF, always ask specifically for the `include:` value to merge into your existing record — never let a vendor publish a second standalone `v=spf1` record.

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
