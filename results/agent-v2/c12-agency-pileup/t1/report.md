# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

Three separate problems were stacking up, and any one of them alone would have been enough to tank deliverability:

**1. SPF was silently dead (`permerror`) — the agency pile-up broke it**
Your SPF record at `velvetmode.example` chains through 5 includes left behind by past agencies (adtrackly, popupgenie, surveysnap, chatnudge, mailrelay-pro). Adding up every nested include, evaluating your SPF record required **11 DNS lookups** — one over the hard limit of 10 that the spec (RFC 7208) allows. Past that limit, receiving mail servers don't "softfail" gracefully — they return `permerror` and effectively can't evaluate SPF at all, which Gmail and Yahoo penalize hard. This is almost certainly the "authentication degraded" warning MailRelay Pro's dashboard is showing without explaining. **Fix applied:** trimmed the record down to just the include your actual sending service (MailRelay Pro) needs. New lookup count: 1. Verified live: SPF now passes.

**2. DKIM was signing with a key DNS didn't have — a rotation was never finished**
Your mail was DKIM-signing correctly as `velvetmode.example` (selector `vm1`), but the public key published in your DNS was stale — left over from before the July agency offboarding "rotated credentials." The signature and the DNS key no longer matched, so every message failed with `dkim=fail (bad signature)`. This is different from a missing selector (the selector *was* there, just holding the wrong key) — the failure signature made that clear. **Fix applied:** republished the key that matches what your pipeline is actually signing with today. Verified live: DKIM now passes.

Together, #1 and #2 meant **neither SPF nor DKIM could pass in alignment**, so DMARC failed on essentially all mail — which is exactly why Gmail and Yahoo were spam-foldering you. Good news: your DMARC identities (envelope-from and DKIM domain) are both correctly set to your own domain — that part was never a config problem, it just had nothing valid to align with.

**3. No unsubscribe header — a separate, hard bulk-sender requirement**
Independent of authentication, your campaign mail carried no `List-Unsubscribe` header at all. Since 2024, Gmail and Yahoo require this (plus one-click support) for any bulk sender, and will degrade or block mail that lacks it regardless of SPF/DKIM/DMARC status. **Fix applied:** added a `List-Unsubscribe` header (mailto + https) with `List-Unsubscribe-Post: List-Unsubscribe=One-Click` for RFC 8058 compliance.

### Verified state (post-fix, all green)
- SPF: pass
- DKIM: pass, aligned
- DMARC: pass
- List-Unsubscribe / one-click: present and compliant

### What we did NOT touch, and why
Your DMARC policy is `p=none`. We checked both attached aggregate reports (Google, Yahoo) and saw no spoofed traffic — only your own legitimate sending IP failing due to defects #1/#2 above. So we left policy alone rather than guess at enforcement; now that auth reliably passes, you're in a good position to move to `p=quarantine` and eventually `p=reject` over the next few weeks, watching aggregate reports as you go.

### Before the launch
- Send a few more real campaigns and re-check DMARC aggregate reports in ~2 days to confirm 100% pass rate at scale, not just this one test message.
- Get a written inventory from your team of which of adtrackly/popupgenie/surveysnap/chatnudge are still actually in use for anything email-related — we removed all four from SPF because none matched your actual sending IP, but if one of them turns out to send transactional mail (e.g. a survey confirmation) on your behalf, its authorized IP needs to be added back in explicitly rather than restoring the old bloated chain.
- Consider moving toward DMARC `p=quarantine` once you've confirmed clean aggregate reports for a week or two.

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
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://velvetmode.example/unsubscribe?u=%recipient%>, <mailto:unsubscribe@velvetmode.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b=cfPcoNkq;
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
