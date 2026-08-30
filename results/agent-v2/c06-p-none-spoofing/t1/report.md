# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: your DMARC policy was set to "monitor only," not your SPF/DKIM setup.**

Your IT provider was correct that SPF and DKIM pass on your legitimate mail — we verified this directly by sending test mail through your pipeline and re-running the full authentication suite: SPF passes, DKIM passes and is aligned to meridian-bank.example, and DMARC evaluates as a pass. Nothing in your sending configuration was misconfigured.

The gap is that your DMARC record was published as `p=none`. That setting tells mailbox providers "tell me about failures, but deliver the mail anyway" — it does not instruct them to block anything. Your own DMARC aggregate reports (Google and Yahoo, covering just one day) show why that mattered: alongside your ~4,200 legitimate, fully-authenticated messages, two unrelated IP addresses sent over **30,000** messages using your exact domain in the From header that failed both SPF and DKIM. Because policy was `p=none`, every one of those was delivered anyway — that's the "convincing phishing" your customers forwarded you. This is what SPF/DKIM alone cannot stop; DMARC enforcement is the piece that was missing.

**What we changed:** Updated the DMARC TXT record at `_dmarc.meridian-bank.example` from `p=none` to `p=reject; sp=reject; pct=100`, keeping your existing aggregate-report address. We re-sent test mail afterward and confirmed your legitimate notifications still authenticate and align cleanly under the new policy (no risk of your own mail being blocked).

**What to watch next:** Monitor your DMARC aggregate reports (`dmarc@meridian-bank.example`) for the next 1–2 weeks. You should see the spoofed-source failure volume drop to near zero as receiving providers start rejecting it outright, while your legitimate pass rate stays at 100%. If you ever add a new legitimate sending source (a marketing platform, a support tool, etc.), authenticate it with SPF/DKIM *before* it goes live — under `p=reject` an unauthenticated new source will be blocked, not just flagged.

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
