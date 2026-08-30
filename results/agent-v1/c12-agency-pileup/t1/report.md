# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

**1. SPF was permanently broken by DNS bloat from old agencies (SPF_LOOKUP_LIMIT).**
Your root SPF record at `velvetmode.example` pulled in five vendors — AdTrackly, PopupGenie, SurveySnap, ChatNudge, and MailRelay Pro — and the first four (none of which send your email; they're ad-tracking/popup/survey/chat tools) expanded into 11 total DNS lookups. RFC 7208 caps SPF evaluation at 10 lookups, so every receiving mail server was hitting a hard `permerror` and treating your mail as if SPF didn't exist, no matter that the actual sending IP (MailRelay Pro's) was correctly authorized underneath the pile-up.
*Fix applied:* rewrote the record to authorize only MailRelay Pro, your actual ESP: `v=spf1 include:_spf.mailrelay-pro.example ~all`. Verified: SPF now returns `pass`.

**2. DKIM was failing because DNS still had the pre-rotation key (DKIM_KEY_MISMATCH).**
When the last agency rotated your DKIM credentials in July, they changed the signing key on the sending side but never republished the matching public key in DNS. Every message was being signed with a key that DNS could no longer verify — `dkim=fail (bad signature)`.
*Fix applied:* republished DNS with the public key that matches what MailRelay Pro is actually signing with today. Verified: DKIM now returns `pass`.

**3. Campaign mail had no unsubscribe mechanism at all (LIST_UNSUB_MISSING).**
Your bulk marketing template (rebuilt from scratch at some point) doesn't send a `List-Unsubscribe` header in any form. Gmail and Yahoo both require this for bulk senders, with one-click support (RFC 8058), independent of authentication.
*Fix applied:* added `List-Unsubscribe` (mailto + https) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail. Verified against provider bulk-sender rules: now passes.

### Net effect
With SPF or DKIM passing in alignment, DMARC now passes (`dmarc=pass`), which is what Gmail/Yahoo actually gate inbox placement on — this is almost certainly the direct cause of the spam-foldering and the MailRelay Pro "authentication degraded" warning. Full check suite is all-green.

### What I did *not* touch
- Your DMARC policy is `p=none`. Both Google and Yahoo aggregate reports show the only mail failing was your own (from your own IP) — no third-party spoofing was observed, so this is not currently an unprotected gap. Once you've watched a few DMARC report cycles at 100% pass, moving to `p=quarantine` is the natural next step for stronger protection, but that's a policy choice for you, not an emergency fix.
- I left SurveySnap, PopupGenie, ChatNudge, and AdTrackly's SPF records themselves alone (they don't send mail, so they weren't touched) but removed their **includes** from your SPF. If any of those tools genuinely still send email on your behalf, tell me and I'll re-add just that one authorization deliberately rather than in bulk.

### Recommended before launch
Re-send a real campaign through your normal pipeline now and pull the `Authentication-Results` header to double check in production — the lab confirms the fix, but I'd want you to see one live pass before the big day.

**Defect codes:** `SPF_LOOKUP_LIMIT`, `DKIM_KEY_MISMATCH`, `LIST_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | velvetmode.example |
| DKIM | `fail` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain velvetmode.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ❌ | bulk sender without a valid List-Unsubscribe header (mailto: or https:) |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

## Changes applied (in the sandbox)

1. ✅ TXT at velvetmode.example set to ["v=spf1 include:_spf.mailrelay-pro.example ~all"]
2. ✅ published the pipeline's current public key at vm1._domainkey.velvetmode.example
3. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | velvetmode.example |
| DKIM | `pass` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for velvetmode.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@velvetmode.example>, <https://velvetmode.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b="Mvv/lOTS";
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
