# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS cleanup two weeks ago introduced a typo in the SPF record: it now reads `ipv4:203.0.113.40` instead of the correct `ip4:203.0.113.40`. `ipv4` isn't a real SPF term, so every mailbox provider checking your SPF record hits a parsing error (`permerror`) instead of a pass — that's exactly the "550 SPF check failed - permanent error" bounce you saw. The IP and backup-mailer include were both still correctly named; only the mechanism keyword itself was mistyped, easy to miss at a glance.

Separately (and this was true before the cleanup too, as far as I can tell from your pipeline config): your outgoing mail was never DKIM-signed at all. With SPF broken, there was no second signal for Outlook/Gmail to fall back on, so DMARC evaluated to a hard fail on every message — which is why receipts were landing in junk or bouncing outright rather than just showing a warning.

### What I verified

- Queried your live SPF record and reproduced the exact failure by sending a test receipt through your pipeline: `spf=permerror ... Unknown mechanism ipv4`.
- Your attached Outlook (Microsoft) DMARC aggregate report independently confirms the same thing from the real world: 187 of your messages in that reporting window show `spf=permerror` from your sending IP.
- Confirmed no DKIM signature was present on the test message (`dkim=none, message not signed`), consistent with your pipeline config having no signing key set up.

### What I changed

1. Fixed the SPF record: `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all`.
2. Enabled DKIM signing for `gearbox-parts.example` (selector `s1`) and published the public key in DNS.

### Confirmed fixed

Re-sent a test receipt after both changes: `spf=pass`, `dkim=pass` (aligned), `dmarc=pass`. Full check suite is now all-green.

### What to watch

- Nothing else needed for now — you're a low-volume, receipts-only sender, so none of Google/Yahoo's bulk-sender rules (List-Unsubscribe, etc.) apply to you.
- Your DMARC policy is `p=none` (monitor-only), which is reasonable while you confirm the fix holds. Once a couple of weeks of aggregate reports look clean, consider moving to `p=quarantine` for stronger protection against spoofing — no urgency today.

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
2. ✅ DKIM signing enabled for d=gearbox-parts.example s=s1; public key published at s1._domainkey.gearbox-parts.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | gearbox-parts.example |
| DKIM | `pass` | d=gearbox-parts.example s=s1 (aligned) |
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
 dkim=pass header.i=@gearbox-parts.example header.s=s1 header.a=rsa-sha256 header.b=suiDrWSA;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
