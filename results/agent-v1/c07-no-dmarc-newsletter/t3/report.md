# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

Good news first: your SPF and DKIM were set up correctly back in 2021 and still work today — every test message came back `spf=pass` and `dkim=pass` with proper alignment to `sunset-yoga.example`. That part was never the issue, so nothing there needed touching.

The real problems were two things Google and Yahoo started *requiring* for bulk senders (≥5,000 msgs/day) in February 2024 — which lines up exactly with when your members started seeing trouble:

1. **No DMARC record at all.** Your zone never had a `_dmarc.sunset-yoga.example` TXT record. This is also *why* you never got any weekly aggregate reports to show your IT friend — there was nowhere for Google/Yahoo to send them. Without any DMARC record, both providers treat bulk mail as non-compliant regardless of SPF/DKIM passing, which is very likely what's driving the "be careful with this message" banners and spam placement.

2. **No `List-Unsubscribe` header.** Your announcement emails had no unsubscribe header of any kind, one-click or otherwise. This is a hard requirement for bulk senders at both providers.

### What I changed

- Published `_dmarc.sunset-yoga.example TXT "v=DMARC1; p=none; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1"`. Policy is `p=none` (monitor-only) since there's no evidence of anyone spoofing your domain — this just turns on reporting and satisfies the "must have a DMARC record" rule. You'll start receiving weekly aggregate reports at `dmarc-reports@sunset-yoga.example` (make sure that mailbox exists/is monitored).
- Added `List-Unsubscribe: <mailto:unsubscribe@sunset-yoga.example>, <https://sunset-yoga.example/unsubscribe>` plus `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to outgoing mail, satisfying the RFC 8058 one-click requirement.

### Verified

Re-ran the full check suite and a live test send after each change: `dmarc=pass (p=NONE)`, `List-Unsubscribe present`, `RFC 8058 one-click unsubscribe supported` — all provider rules and zone checks now green.

### What to watch next

- Once a few weeks of DMARC aggregate reports come in, if they're clean (no unexpected sources failing), consider tightening the policy from `p=none` to `p=quarantine` for stronger anti-spoofing protection. I'd wait for report data before doing that rather than jumping straight to enforcement.
- Make sure `dmarc-reports@sunset-yoga.example` and the unsubscribe endpoints are real, monitored addresses — Google/Yahoo will send reports there and members will use the unsubscribe links.

**Defect codes:** `DMARC_MISSING`, `LIST_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `none` | policy p=none published |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ❌ | no valid DMARC record found for sunset-yoga.example (required for bulk senders since Feb 2024) |
| LIST_UNSUBSCRIBE_PRESENT | ❌ | bulk sender without a valid List-Unsubscribe header (mailto: or https:) |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:sunset-yoga.example | ✅ | 1 SPF record at sunset-yoga.example |

## Changes applied (in the sandbox)

1. ✅ TXT at _dmarc.sunset-yoga.example set to ["v=DMARC1; p=none; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1"]
2. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@sunset-yoga.example>, <https://sunset-yoga.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:sunset-yoga.example | ✅ | 1 SPF record at sunset-yoga.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of schedule@sunset-yoga.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@sunset-yoga.example header.s=sy1 header.a=rsa-sha256 header.b=RJzTq49L;
 spf=pass (mx.recipient-corp.example: domain of schedule@sunset-yoga.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=schedule@sunset-yoga.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=sunset-yoga.example header.d=sunset-yoga.example
```

</details>
