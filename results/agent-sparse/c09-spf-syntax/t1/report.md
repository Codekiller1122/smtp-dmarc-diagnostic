# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**What broke:** During the DNS cleanup, the SPF record's IP mechanism got retyped from `ip4:203.0.113.40` to `ipv4:203.0.113.40`. `ipv4` isn't valid SPF syntax, so every receiving mail server that checked it returned a permanent error — that's exactly the "550 SPF check failed - permanent error" bounce you saw, and it's confirmed in Outlook's own DMARC report (spf=permerror on your legitimate sending IP).

On top of that, we found your sending pipeline wasn't DKIM-signing your receipts at all. That's a separate, pre-existing gap — with SPF broken, there was no backup authentication method, so DMARC failed on every message. Since your DMARC policy is `p=none`, Outlook/Gmail didn't reject the mail outright but routed a lot of it to junk instead, which matches what your customers reported.

**What we fixed:**
1. Corrected the SPF record back to `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all`.
2. Turned on DKIM signing for gearbox-parts.example (selector `default`) and published the public key in DNS.

**Verified:** A test receipt now passes SPF, DKIM, and DMARC (all aligned), and the full deliverability check suite is all-green.

**What to watch:** Nothing else needs attention right now — you're a low-volume transactional sender, so the bulk-sender (List-Unsubscribe) rules don't apply to you. If you do any more manual DNS edits, double-check mechanism names (`ip4`/`ip6`, not `ipv4`/`ipv6`) before saving — that single typo caused this whole incident.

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
 dkim=pass header.i=@gearbox-parts.example header.s=default header.a=rsa-sha256 header.b=oA3Q5twx;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
