# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS cleanup two weeks ago introduced a typo in the SPF record: `ip4:203.0.113.40` was retyped as `ipv4:203.0.113.40`. `ipv4` isn't a valid SPF mechanism (the correct term is `ip4`), so every mailbox provider's SPF check chokes on it and returns a **permanent error**, not just a fail. That's exactly the "550 SPF check failed - permanent error" bounce you saw — it wasn't Outlook or Gmail being aggressive, it was a one-character typo breaking SPF for 100% of your mail.

That alone would normally still leave DKIM to carry the message through DMARC, but your sending pipeline turned out to not be DKIM-signing your mail at all — no key, no signature, nothing. So once SPF broke, there was no fallback, and DMARC failed outright, which is why mail was landing in junk or getting bounced instead of quietly degrading.

We confirmed both independently: a live DNS lookup showed the `ipv4:` typo, a test send reproduced the exact permerror bounce text, and the same failure shows up in your own Outlook DMARC aggregate report — for mail sent from your real, legitimate server IP (203.0.113.40), not from a spoofer. No sign of anyone impersonating your domain in that report.

### What we fixed

1. **SPF**: corrected `ipv4:203.0.113.40` back to `ip4:203.0.113.40` in the TXT record at `gearbox-parts.example`.
2. **DKIM**: enabled DKIM signing on the pipeline for `gearbox-parts.example` (selector `mail`) and published the public key in DNS.

A follow-up test send now shows SPF pass, DKIM pass, and DMARC pass with full alignment, and the full check suite is all-green.

### What to watch next

- Your DMARC policy is still `p=none` (monitor-only) — reasonable while you confirm the fix holds, but once you see a week or two of clean aggregate reports, consider moving to `p=quarantine` so a future misconfiguration doesn't silently get through again.
- If your registrar's editor "cleans up" or reformats TXT records again, diff the SPF value afterward — `ip4` vs `ipv4` is exactly the kind of one-character change that's easy to miss by eye but breaks everything.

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
 dkim=pass header.i=@gearbox-parts.example header.s=mail header.a=rsa-sha256 header.b=GWDy64Bx;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
