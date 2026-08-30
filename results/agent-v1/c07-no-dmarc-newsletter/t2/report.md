# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually wrong

Good news: your MailRelay Pro setup from 2021 — the SPF record and DKIM signing — was never broken. I sent test mail through your exact pipeline and both SPF and DKIM passed cleanly, aligned to sunset-yoga.example, before I changed anything.

The real problem was that **you never had a DMARC record published**. Since February 2024, Gmail and Yahoo require any sender doing bulk volume (you're at ~6,500/week) to publish DMARC, on top of SPF/DKIM. Without one, Google/Yahoo can't confirm your mail is legitimately yours even though SPF and DKIM technically pass — so they route it to spam or show the "be careful with this message" warning. This also explains why your IT friend's request for "DMARC weekly reports" came up empty: there was no DMARC record telling anyone (including you) to generate those reports.

Second, on the same message you sent us, there was no `List-Unsubscribe` header at all — another hard requirement for bulk senders under the same Feb 2024 rules.

Nothing here is a symptom of "Google changing rules and now punishing you for old config" in the sense of your old config decaying — it's that a new requirement was added in Feb 2024 that your setup, unchanged since 2021, never had.

### What I changed (verified in the lab, pending your approval to apply for real)

1. **Published a DMARC record**: `_dmarc.sunset-yoga.example` → `v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc-reports@sunset-yoga.example; ruf=mailto:dmarc-reports@sunset-yoga.example; fo=1`
   - `p=quarantine` is safe to start at (not `none`) because your SPF and DKIM already pass reliably and aligned — verified by test send.
   - The `rua=` address is where you'll now start receiving the weekly aggregate reports your IT friend asked about.
2. **Added unsubscribe headers** to outgoing mail: `List-Unsubscribe` (mailto + https link) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, satisfying the one-click requirement.

After both changes, a fresh test send came back fully clean: SPF pass, DKIM pass, **DMARC pass (p=quarantine, aligned)**, and the full bulk-sender check suite is all green.

### What to watch next

- Once this is applied for real, start watching the `dmarc-reports@sunset-yoga.example` mailbox — you'll get your first aggregate report within a day or two, and it'll show you exactly who is sending as your domain (legitimate sources plus any spoofers).
- After a few weeks of clean reports, consider moving from `p=quarantine` to `p=reject` for stronger protection — no rush, `quarantine` already satisfies the bulk-sender requirement.
- Real domain still needs your actual unsubscribe link wired to `https://sunset-yoga.example/unsubscribe` and mailbox `unsubscribe@sunset-yoga.example` — the lab used those as placeholders to prove the header format works.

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

1. ✅ TXT at _dmarc.sunset-yoga.example set to ["v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc-reports@sunset-yoga.example; ruf=mailto:dmarc-reports@sunset-yoga.example; fo=1"]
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
