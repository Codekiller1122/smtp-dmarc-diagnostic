# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

**1. SPF was failing for everyone, always (`SPF_LOOKUP_LIMIT`)**
Your SPF record at `velvetmode.example` still chained in five past agencies' tools (adtrackly, popupgenie, surveysnap, chatnudge, plus your live ESP MailRelay Pro). Walking the include chain costs 11 DNS lookups; the SPF spec caps this at 10, so every mailbox provider hit a hard `permerror` and treated your mail as if SPF didn't exist — regardless of whether MailRelay Pro itself was a legitimate sender. This is very likely what MailRelay Pro's "authentication degraded" warning was reacting to.

*Fix applied:* trimmed the record to only the sender your DMARC reports actually show delivering mail — MailRelay Pro:
`v=spf1 include:_spf.mailrelay-pro.example ~all`
Verified: SPF now returns `pass` on a live test send. If any of the other four vendors are still genuinely in use for mail, let us know and we'll add just that one back — each one you add should be checked against the 10-lookup budget.

**2. DKIM was signing with a key DNS didn't have (`DKIM_KEY_MISMATCH`)**
The July agency-offboarding "credential rotation" rotated the DKIM signing key in your sending pipeline but never updated the public key published at `vm1._domainkey.velvetmode.example`. Every message was cryptographically signed with a key nobody could verify — `dkim=fail (bad signature)`, not a missing-selector or tampered-body issue.

*Fix applied:* published the pipeline's current public key to `vm1._domainkey.velvetmode.example`. Verified: DKIM now returns `pass` and is aligned with your From domain.

**3. No unsubscribe mechanism at all (`LIST_UNSUB_MISSING`)**
Your rebuilt templates carry no `List-Unsubscribe` header whatsoever. Gmail and Yahoo both require this (plus one-click support) for bulk senders; its total absence is an automatic reputation/spam penalty independent of authentication.

*Fix applied:* added a compliant `List-Unsubscribe` (mailto + https) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to the outgoing pipeline. Verified against Google/Yahoo's bulk-sender check.

### Confirmed end state
A full test send now comes back `spf=pass`, `dkim=pass`, `dmarc=pass` (aligned on DKIM and SPF both), and the automated check suite is all-green.

### One thing to watch, not a defect
Your DMARC policy is `p=none` (monitor-only). Both aggregate reports show only your own ESP's IP sending as your domain — no spoofing activity was observed — so there's no urgent protection gap today. But `p=none` also means DMARC isn't actually blocking anything yet. Once you've watched a few days of clean aggregate reports post-fix, we'd recommend moving to `p=quarantine` and eventually `p=reject` so the authentication you now have actually protects the domain.

### For your launch in 12 days
Re-pull a DMARC aggregate report after ~48 hours to confirm the fix holds at volume, and avoid letting a future agency add more SPF includes without checking the lookup count first — that's exactly how this happened.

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
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://velvetmode.example/unsubscribe?u=%recipient_id%>, <mailto:unsubscribe@velvetmode.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b=MM0FYCKY;
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
