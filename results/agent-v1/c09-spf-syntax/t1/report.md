# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What broke

Your DNS cleanup two weeks ago changed the SPF mechanism for your outgoing IP from `ip4:203.0.113.40` to `ipv4:203.0.113.40`. That extra "v" matters a lot: `ipv4` is not a valid SPF instruction. When Outlook, Gmail, etc. try to parse your SPF record and hit an unrecognized term, the whole check fails with a **permanent error (permerror)** — which is exactly the "550 SPF check failed - permanent error" bounce you saw. This wasn't a spacing issue, it was that one mis-typed mechanism name.

On top of that, we found your sending pipeline was **not adding a DKIM signature to any outgoing mail**. That's normally a safety net — even if SPF has a problem, a passing, aligned DKIM signature can still get your DMARC to pass. But with no DKIM signature present, there was no second leg of authentication, so mail either bounced (SPF permerror) or landed in junk (DMARC fail) at mailbox providers that grade on both.

Your DMARC report from Outlook.com confirms this wasn't a one-off: 187 messages from your sending IP over one day all came back `dkim=fail` (no signature) and `spf=permerror`, consistent with the receipt in evidence.

### What we verified and fixed

1. **SPF syntax** — Queried live DNS, confirmed `ipv4:` in the record, reproduced the exact permerror via a test send. Fixed by republishing the record as `v=spf1 ip4:203.0.113.40 include:_spf.backupmailer.example ~all`. Re-sent: SPF now returns `pass`.
2. **DKIM signing** — Confirmed via test send that mail carried no DKIM signature at all. Enabled DKIM signing for `gearbox-parts.example` with selector `receipts`, which generated a keypair and published the public key in DNS. Re-sent: DKIM now returns `pass`, aligned with your From domain.
3. **End-to-end** — Full check suite now reports **all green**: SPF pass, DKIM pass, DMARC pass (aligned). Your DMARC policy is still `p=none` (monitor-only), which is appropriate to keep for now while you watch reports.

### What to watch next

- Your DMARC `rua` reports go to `ray@gearbox-parts.example` — keep an eye on the next report cycle to confirm the `dkim=fail`/`spf=permerror` counts drop to zero now that both are fixed.
- At ~200 transactional receipts/day with no marketing sends, you don't need `List-Unsubscribe` headers — the bulk-sender rules (Gmail/Yahoo one-click unsubscribe) don't apply to you, so no action needed there.
- If you ever do another DNS "cleanup," double check any `ip4:`/`ip6:` mechanisms character-by-character — a single wrong character turns SPF into a hard permanent failure rather than a soft one.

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
 dkim=pass header.i=@gearbox-parts.example header.s=receipts header.a=rsa-sha256 header.b=cQK7Wudt;
 spf=pass (mx.recipient-corp.example: domain of receipts@gearbox-parts.example designates 203.0.113.40 as permitted sender)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=pass (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
