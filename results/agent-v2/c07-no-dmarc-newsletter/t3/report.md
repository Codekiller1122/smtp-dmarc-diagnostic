# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually wrong

Good news first: your SPF and DKIM setup from 2021 was never broken. Every test message we sent through MailRelay Pro passes SPF (`sunset-yoga.example` authorizes MailRelay's sending IP) and passes DKIM with a valid, correctly-matched key (selector `sy1`) — and both are properly aligned to your `From:` domain. That part of your setup was healthy the whole time, which is exactly why "we haven't touched DNS" didn't add up as an explanation — the DNS you *had* was fine.

What was missing is two things Google and Yahoo started **requiring** for bulk senders in February 2024 (matching the timing you noticed):

1. **No DMARC record at all.** A lookup for `_dmarc.sunset-yoga.example` came back with nothing published. That's exactly why your IT-savvy friend's request for "weekly DMARC reports" turned up empty — there was no `rua=` reporting address anywhere for reports to be sent to, because there was no DMARC record in the first place.
2. **No `List-Unsubscribe` header** on your announcement emails. The sample you sent us confirms it's absent, and at ~6,500 recipients/week you're squarely inside Gmail/Yahoo's bulk-sender bracket, where a working one-click unsubscribe is mandatory.

Neither of these causes an authentication failure by itself, but both are now hard requirements Gmail and Yahoo check before deciding whether a message goes to spam or gets the "be careful with this message" warning — which explains both symptoms you reported.

### What we changed

- Published `v=DMARC1; p=none; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1` at `_dmarc.sunset-yoga.example`. Policy starts at `p=none` (monitor-only) so nothing gets rejected while you start receiving aggregate reports for the first time; once a few weeks of reports confirm only your known senders are using your domain, we recommend moving to `p=quarantine` and eventually `p=reject`.
- Added `List-Unsubscribe` (mailto + https link) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers to every outgoing bulk message, satisfying the RFC 8058 one-click requirement.

### Verified

Re-running the full check suite after these changes shows SPF pass, DKIM pass/aligned, **DMARC pass (aligned)**, and all Gmail/Yahoo bulk-sender rules green — DMARC record present, List-Unsubscribe present, one-click unsubscribe present. No remaining failures.

### What to watch next

- You'll start receiving DMARC aggregate reports at `dmarc-reports@sunset-yoga.example` within a day or two — hang onto a few weeks of them (that's the report your friend was asking about).
- Once those reports show no unexpected senders using your domain, tighten the policy from `p=none` to `p=quarantine`/`p=reject` for stronger anti-spoofing protection.
- No DNS or DKIM key changes are needed beyond what we made — your original SPF/DKIM setup can stay as-is.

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
