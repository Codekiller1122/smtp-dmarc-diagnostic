# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS "cleanup" introduced a typo in the SPF record for gearbox-parts.example. It read:

    v=spf1 ipv4:203.0.113.40 include:_spf.backupmailer.example ~all

`ipv4` is not a valid SPF term — the correct mechanism is `ip4`. Because the record no longer parses, every receiving mail server that evaluates it (Outlook, Gmail, etc.) hits a permanent SPF error (`permerror`) instead of a pass. Outlook's own DMARC report from Aug 12 confirms this: all 187 of your messages that week — all from your real sending IP, 203.0.113.40 — came back `spf=permerror`, `dkim=fail`, exactly matching the bounce your customer saw ("550 SPF check failed - permanent error").

On top of that, your sending pipeline wasn't DKIM-signing messages at all. Normally a DKIM pass can carry DMARC even if SPF has a bad day (e.g. after a forward), but with no DKIM signature in place, the SPF typo took down your entire authentication posture, and DMARC failed outright — which is why mail was bouncing or landing in junk rather than just picking up a minor score penalty.

### What I verified and changed

1. Sent a test message through your current pipeline — reproduced `spf=permerror ("Unknown mechanism ipv4")` and `dkim=none (message not signed)`, confirming both root causes before touching anything.
2. Fixed the SPF record: `ipv4:` → `ip4:`, keeping your server IP and backup mailer include exactly as they were otherwise.
3. Enabled DKIM signing for gearbox-parts.example (selector `mail`) and published the public key in DNS.
4. Re-sent a test message: `spf=pass`, `dkim=pass` (aligned), `dmarc=pass`. Ran the full check suite: all green, no remaining failures.

### What to watch next

- Your DMARC policy is still `p=none` (monitor-only). Now that both SPF and DKIM pass cleanly, once you're comfortable watching a few more aggregate reports, you can consider moving to `p=quarantine` for stronger protection against spoofing — no rush, nothing in the current reports suggests anyone is spoofing your domain.
- If you touch DNS again, double-check any `ip4:`/`ip6:` mechanism spelling by hand — a registrar "retype" is exactly the kind of change that silently breaks SPF syntax without looking wrong at a glance.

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
2. ✅ DKIM signing enabled for d=gearbox-parts.example s=mail; public key published at mail._domainkey.gearbox-parts.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | gearbox-parts.example |
| DKIM | `pass` | d=gearbox-parts.example s=mail (aligned) |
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
 dkim=pass header.i=@gearbox-parts.example header.s=mail header.a=rsa-sha256 header.b=f6AfQV7E;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
