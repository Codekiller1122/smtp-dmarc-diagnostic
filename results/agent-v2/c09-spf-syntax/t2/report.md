# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**What broke:** During the DNS cleanup, the SPF record's mechanism for your own server IP was retyped from `ip4:203.0.113.40` to `ip4v:203.0.113.40` — that extra "v" turns it into gibberish SPF can't parse. Every mailbox provider that checks SPF (Outlook, Gmail included) hit that unknown term and gave up with a permanent error, which is exactly the "550 SPF check failed - permanent error" bounce you saw. Your backup mailer's include and the `~all` at the end were untouched and fine.

Separately — and this was true before your DNS edit too — your sending pipeline was never set up to DKIM-sign your mail. So once SPF broke, there was no second signal (DKIM) for Outlook/Gmail to fall back on, and DMARC had nothing aligned to pass on. That combination is why mail was landing in junk or bouncing outright instead of just getting a minor warning.

**What I fixed and verified:**
1. Corrected the SPF record back to `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all`. Re-sent a test message: SPF now returns `pass`.
2. Turned on DKIM signing for gearbox-parts.example (selector `default`) and published the public key. Re-sent a test message: DKIM now returns `pass`, aligned with your From domain.
3. Full check suite now reports all green: SPF pass, DKIM pass, DMARC pass, no zone lint issues.

**What to watch:** Your DMARC policy is still `p=none` (monitor-only), which is appropriate while you confirm things are stable — after a week or two of clean reports, consider moving it to `p=quarantine` for real protection against spoofing. No bulk-sender list-unsubscribe requirements apply to you since this is transactional receipt mail, not marketing bulk. If you do any future DNS "cleanup," paste the resulting TXT record here before publishing it — `ip4` vs `ipv4` is an easy typo that reads fine to a human but breaks every recipient equally.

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
 dkim=pass header.i=@gearbox-parts.example header.s=default header.a=rsa-sha256 header.b=NbOzGYts;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
