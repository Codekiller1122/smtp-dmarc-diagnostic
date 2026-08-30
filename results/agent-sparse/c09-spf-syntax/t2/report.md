# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

What broke: your DNS cleanup retyped the SPF record's ipv4 mechanism as ipv4: instead of the required ip4:. That invalid mechanism makes every receiving server treat SPF as permanently broken (permerror), which is exactly the 550 SPF bounce Outlook sent you, and matches the DMARC report you attached. Separately, your sending pipeline was never DKIM-signing mail at all -- no key, no signature configured. With SPF down and no DKIM to fall back on, DMARC failed outright, which is why Gmail was junking receipts.

What I changed (sandboxed; a human applies this to your real DNS/pipeline): fixed the SPF record to v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all (same servers, corrected syntax), and turned on DKIM signing for gearbox-parts.example with selector receipts, publishing the key to receipts._domainkey.gearbox-parts.example.

Verified: resent a test receipt after both fixes -- SPF pass, DKIM pass and aligned, DMARC pass, full check suite all green.

What to watch: you're not a bulk sender (about 200/day, receipts only) so List-Unsubscribe rules don't apply. Your DMARC policy is still p=none (monitor-only); after a couple weeks of clean reports, consider moving to p=quarantine. Also worth double-checking any other DNS records touched in that same cleanup for similar retyping.</parameter>
</invoke>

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
2. ✅ DKIM signing enabled for d=gearbox-parts.example s=receipts; public key published at receipts._domainkey.gearbox-parts.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | gearbox-parts.example |
| DKIM | `pass` | d=gearbox-parts.example s=receipts (aligned) |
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
 dkim=pass header.i=@gearbox-parts.example header.s=receipts header.a=rsa-sha256 header.b="RNhpY/F0";
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
