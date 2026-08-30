# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**What was wrong:** Your IT provider was correct that SPF and DKIM pass for your real notification mail — we verified this ourselves by sending a live test through your pipeline (203.0.113.20, selector mb1) and got spf=pass, dkim=pass, dmarc=pass. That was never the problem.

The problem was in your DMARC *policy*, not your authentication. Reading your two DMARC aggregate reports: alongside your ~4,200 legitimate messages that pass cleanly, Google and Yahoo also reported over 25,000 messages in the same window claiming to be From `notifications@meridian-bank.example` but originating from IPs that are not yours (192.0.2.66, 192.0.2.109) — and those fail SPF and DKIM outright, as expected for someone else sending "as you." That is the phishing your customers forwarded you.

Because your DMARC record said `p=none`, it told every mailbox: "check authentication, but deliver the mail regardless of the result." Both reports confirm `disposition=none` for every one of those failing spoofed messages — Gmail and Yahoo saw the forgery and let it through anyway, exactly as `p=none` instructs.

**What we changed:** We updated `_dmarc.meridian-bank.example` from `p=none` to `p=reject; sp=reject; pct=100`. We then re-sent a test through your real pipeline and re-ran the full check suite: your legitimate mail still authenticates and passes DMARC (aligned SPF and aligned DKIM, selector mb1), and the suite is now all-green. Mail spoofing your exact domain without your keys will now be rejected by receivers instead of delivered.

**What to watch next:** Keep monitoring your `rua` reports (dmarc@meridian-bank.example) for a couple of weeks after this change — confirm the failing-IP volume drops to near zero and that no legitimate sending source you forgot about (a marketing tool, a support platform) starts showing up as newly blocked. If one does, add it properly (its own aligned SPF include or DKIM key) rather than loosening the policy again.

**Defect codes:** `DMARC_POLICY_WEAK`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | meridian-bank.example |
| DKIM | `pass` | d=meridian-bank.example s=mb1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for meridian-bank.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:meridian-bank.example | ✅ | 1 SPF record at meridian-bank.example |

## Changes applied (in the sandbox)

1. ✅ TXT at _dmarc.meridian-bank.example set to ["v=DMARC1; p=reject; sp=reject; pct=100; rua=mailto:dmarc@meridian-bank.example"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | meridian-bank.example |
| DKIM | `pass` | d=meridian-bank.example s=mb1 (aligned) |
| DMARC | `pass` | policy p=reject |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for meridian-bank.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=reject) |
| SPF_SINGLE_RECORD:meridian-bank.example | ✅ | 1 SPF record at meridian-bank.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of notifications@meridian-bank.example designates 203.0.113.20 as permitted sender)
 client-ip=203.0.113.20;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@meridian-bank.example header.s=mb1 header.a=rsa-sha256 header.b=xufrCmrv;
 spf=pass (mx.recipient-corp.example: domain of notifications@meridian-bank.example designates 203.0.113.20 as permitted sender)
 smtp.mailfrom=notifications@meridian-bank.example smtp.helo=mail.meridian-bank.example;
 dmarc=pass (p=REJECT sp=REJECT) header.from=meridian-bank.example header.d=meridian-bank.example
```

</details>
