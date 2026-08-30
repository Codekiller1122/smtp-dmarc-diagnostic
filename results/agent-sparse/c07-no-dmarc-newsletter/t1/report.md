# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: missing DMARC record and missing unsubscribe headers — not an authentication failure.**

Good news first: your SPF and DKIM were set up correctly back in 2021 and never broke. Every test message we sent through MailRelay Pro passed SPF and passed DKIM, aligned to sunset-yoga.example. That's not why Gmail and Yahoo started treating you as spam.

What actually happened: in February 2024, Google and Yahoo began requiring two additional things from any sender pushing 5,000+ messages/day (which you are, at ~6,500/week): (1) a **DMARC** policy record on your domain, and (2) a one-click **List-Unsubscribe** header on every message. Your domain had neither — and it wasn't a misconfiguration that broke, it simply was never set up, which is also why your IT friend's request for "DMARC weekly reports" came up empty: with no DMARC record, there was no address for reports to go to, so none were ever generated. Yahoo applying the same rule "more recently" is consistent with their rollout trailing Google's.

**What we changed (in your sandbox — a human will review before this goes live):**
1. Published `v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1` at `_dmarc.sunset-yoga.example`. This also gives you the weekly aggregate reports your friend was asking about, sent to the mailbox we specified — point that at whatever inbox/tool you want to monitor.
2. Added `List-Unsubscribe` (mailto + https link) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers to your outgoing pipeline, satisfying the RFC 8058 one-click requirement.

**Verified:** a fresh test send now comes back `dmarc=pass (p=QUARANTINE)` with both SPF and DKIM aligned, and the full deliverability check suite is all-green (DMARC, List-Unsubscribe, and one-click unsubscribe rules all pass).

**What to watch next:** once this is live, check your DMARC aggregate reports weekly for the first month to confirm no legitimate mail stream of yours (e.g. a different sending tool) is failing alignment. We set the policy to `p=quarantine` rather than `p=reject` as a safer starting point — you can tighten it later once the reports show everything aligning cleanly.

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

1. ✅ TXT at _dmarc.sunset-yoga.example set to ["v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1"]
2. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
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
 dmarc=pass (p=QUARANTINE) header.from=sunset-yoga.example header.d=sunset-yoga.example
```

</details>
