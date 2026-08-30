# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS cleanup two weeks ago retyped one character group in your SPF TXT record: `ip4:203.0.113.40` became `ipv4:203.0.113.40`. `ipv4` is not a real SPF mechanism (the standard only recognizes `ip4`), so every mailbox provider checking your mail hit a **permanent parsing error** on the whole record — not just a soft failure. That's the literal cause of the "550 SPF check failed - permanent error" bounce, and it also explained why even senders who'd normally get through started failing.

Separately — and unrelated to the DNS cleanup — we found your sending pipeline has never been DKIM-signing your receipts. With SPF broken, there was no second signal (DKIM) left to keep DMARC passing, so Gmail and Outlook had nothing to authenticate your mail by and routed it to junk or bounced it outright.

### What we verified
- Queried the live SPF record and reproduced the exact permerror via a test send before touching anything.
- Confirmed via the pipeline config and a test send that outgoing mail carried no DKIM signature at all.
- Checked your one DMARC aggregate report: the only sender reported is your own server IP failing both checks — no evidence of anyone spoofing your domain, so your `p=none` policy is not currently hiding an attack.

### What we fixed
1. Corrected the SPF record to `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all` (same IP and backup mailer you already had authorized — just valid syntax now).
2. Enabled DKIM signing for `gearbox-parts.example` (selector `gb1`) and published the public key in DNS.

### Confirmed result
A fresh test send now comes back **SPF pass, DKIM pass (aligned), DMARC pass**, and the full check suite is all-green.

### What to watch
- Give it 24–48h for DNS TTLs/caches at Gmail/Outlook to pick up the corrected SPF record everywhere.
- Keep an eye on your DMARC `rua` reports (mailto:ray@gearbox-parts.example) for a couple of weeks to confirm sustained aligned passes before considering a move from `p=none` to `p=quarantine`.
- If you ever add a third mail source (another ESP, a CRM, etc.), add its SPF `include` or DKIM selector rather than retyping the whole record by hand — that's what triggered this incident.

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
2. ✅ DKIM signing enabled for d=gearbox-parts.example s=gb1; public key published at gb1._domainkey.gearbox-parts.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | gearbox-parts.example |
| DKIM | `pass` | d=gearbox-parts.example s=gb1 (aligned) |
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
 dkim=pass header.i=@gearbox-parts.example header.s=gb1 header.a=rsa-sha256 header.b=H5zn23IH;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
