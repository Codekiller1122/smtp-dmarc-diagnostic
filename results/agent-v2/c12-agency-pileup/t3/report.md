# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

Three separate problems were stacked on top of each other — all three needed fixing, and all three are now fixed and verified.

**1. SPF was broken (too many DNS lookups → permerror)**
Every marketing tool an agency ever added left an `include:` in your SPF record — ad tracking, a popup tool, a survey tool, a chat-nudge tool, plus MailRelay Pro. Once you follow all those includes to their nested includes, evaluating your SPF record required **11 DNS lookups**, but the email standard caps this at 10. Past that limit, receiving mail servers are required to treat the whole SPF check as a hard error (`permerror`) — which is exactly what Gmail and Yahoo's own reports showed for 100% of your mail. It didn't matter that MailRelay Pro's IP was correctly authorized deep in that chain; the lookup budget ran out before it got there.
*Fix:* your SPF record now only includes MailRelay Pro — the service that is actually sending your mail (confirmed against your pipeline config). That's 1 lookup. If any of the other tools (adtrackly/popupgenie/surveysnap/chatnudge) are still sending mail on your behalf (not just tracking/popups on your site), tell us and we'll add just that one back deliberately.

**2. DKIM was broken (stale key from the July rotation)**
The agency that rotated credentials during offboarding changed the private key your sending pipeline signs with, but the matching public key was never republished in DNS. Every message was signed with a key that no longer matched what was published, so DKIM verification failed as a "bad signature" — not a missing key, a *mismatched* one.
*Fix:* republished the public key that matches what your pipeline is actually signing with now. DKIM verifies clean.

**3. No unsubscribe header on bulk mail**
Your campaign mail (marked as bulk) had no `List-Unsubscribe` header at all. Since February 2024, Gmail and Yahoo require this (plus one-click support) for any bulk sender, and this is very likely a direct contributor to the spam-foldering independent of the auth failures.
*Fix:* added `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail.

### Why this reads as "complete collapse"
With SPF permerror and DKIM failing, **nothing** aligned for DMARC either — even though your policy is only `p=none` (monitor-only, nothing gets rejected because of it), Gmail/Yahoo's spam filters independently punish unauthenticated bulk mail hard. That's your amber MailRelay Pro warning and the spam-foldering, both explained without needing to invoke anything more exotic.

### Verified state (test message sent through your pipeline just now)
- SPF: **pass** (`style@velvetmode.example` via 198.51.100.10)
- DKIM: **pass**, aligned
- DMARC: **pass**, aligned on both SPF and DKIM
- List-Unsubscribe / one-click: **present**
- Full check suite: **all green**

### What to watch next
- Nothing else in the DNS zone is currently load-bearing for mail — the adtrackly/popupgenie/surveysnap/chatnudge SPF includes were removed from your sending path. If any cancelled agency still has *DKIM* keys or other live access you're unsure about, that's worth a separate access audit, but it's outside what mail authentication evidence can show us.
- Your DMARC policy is still `p=none` (monitor only). Nothing in this ticket's evidence shows anyone spoofing your domain, so we didn't force a policy change — but once you've watched a few days of clean aggregate reports post-launch, moving to `p=quarantine` would close the gap DMARC is currently leaving open.
- Keep an eye on the next aggregate reports to confirm the fix holds in production, not just in this lab.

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
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@velvetmode.example>, <https://velvetmode.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b="Mvv/lOTS";
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
