# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS cleanup two weeks ago introduced a one-character typo in the SPF record: it now reads `ipv4:203.0.113.40` where it needs to read `ip4:203.0.113.40`. `ipv4` isn't a real SPF term, so every receiving mail server that checks your SPF record hits a permanent parsing error instead of a pass/fail — that's exactly the "550 SPF check failed - permanent error" bounce you saw, and it happened on every single message regardless of which server sent it.

Separately (and unrelated to the cleanup), your sending pipeline was never DKIM-signing your mail. That's normally a backstop — even if SPF has a hiccup, a passing aligned DKIM signature keeps DMARC happy and mail out of junk. With DKIM absent too, there was no fallback, so Gmail/Outlook had nothing authenticating the mail as really from you and routed it to junk or rejected it.

### What I verified

- Queried your live SPF record and reproduced the exact permerror ("Unknown mechanism ipv4") via a test send — matches your bounce report precisely.
- Confirmed via your pipeline config and a test send that no DKIM signature was being applied at all.
- Checked your one DMARC aggregate report (Microsoft/Outlook, Aug 12): 187 messages from your real sending IP, all failing SPF (permerror) and DKIM (none), with disposition "none" — this is your own receipts failing, not someone spoofing your domain. No action needed on that front.

### What I fixed

1. Corrected the SPF record to `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all`.
2. Enabled DKIM signing for `gearbox-parts.example` (selector `default`) and published the public key.

A follow-up test send now shows SPF pass, DKIM pass (aligned), and DMARC pass. The full check suite is all-green.

### What to watch

- You're not a bulk sender (≈200/day, transactional receipts only), so Gmail/Yahoo's bulk-sender rules (List-Unsubscribe, etc.) don't apply to you — nothing to do there.
- Your DMARC policy is still `p=none` (monitor-only). Once you're comfortable with a few weeks of clean aggregate reports, consider moving it to `p=quarantine` for stronger protection — not urgent today.
- Any future DNS edits: double check SPF mechanism prefixes are exactly `ip4:` / `ip6:`, not `ipv4:`/`ipv6:` — this typo is a common cause of silent permerrors.

**Defect codes:** `SPF_SYNTAX_ERROR`, `DKIM_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | gearbox-parts.example |
| DKIM | `none` | d= s= (not aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain gearbox-parts.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:gearbox-parts.example | ✅ | 1 SPF record at gearbox-parts.example |

## Changes applied (in the sandbox)

1. ✅ TXT at gearbox-parts.example set to ["v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all"]
2. ✅ DKIM signing enabled for d=gearbox-parts.example s=default; public key published at default._domainkey.gearbox-parts.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | gearbox-parts.example |
| DKIM | `pass` | d=gearbox-parts.example s=default (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for gearbox-parts.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:gearbox-parts.example | ✅ | 1 SPF record at gearbox-parts.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender) client-ip=203.0.113.40;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@gearbox-parts.example header.s=default header.a=rsa-sha256 header.b=X1Cc6mGc;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
