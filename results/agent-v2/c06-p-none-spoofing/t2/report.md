# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What's actually happening

Your provider is right that authentication passes — we sent test mail through your real pipeline and got a clean `dkim=pass`, `spf=pass`, `dmarc=pass` every time, fully aligned. That was never the problem.

The problem is what your DMARC policy tells other mailboxes to *do* with mail that fails. Your `_dmarc.meridian-bank.example` record was:

```
v=DMARC1; p=none; rua=mailto:dmarc@meridian-bank.example
```

`p=none` means "report failures to us, but deliver them to the inbox anyway." Your own DMARC aggregate reports from Google and Yahoo (covering the week your customers received phishing) show exactly why that hurts you:

| Source | Volume | SPF | DKIM | header.From | Delivered? |
|---|---|---|---|---|---|
| 203.0.113.20 (you) | 4,210 | pass | pass | meridian-bank.example | yes |
| 192.0.2.66 (spoofer) | 18,540 + 5,112 | fail | fail | meridian-bank.example | **yes** |
| 192.0.2.109 (spoofer) | 7,301 | fail | fail | meridian-bank.example | **yes** |

Two outside IPs sent roughly six times more mail claiming to be `notifications@meridian-bank.example` than you actually sent — none of it authenticated — and every message was delivered anyway, because `p=none` never asked receivers to block anything. That's the phishing your customers forwarded.

### What we changed

We updated the record to:

```
v=DMARC1; p=reject; sp=reject; pct=100; rua=mailto:dmarc@meridian-bank.example
```

`p=reject` tells mailboxes that already support DMARC (Google, Yahoo, and most enterprise gateways) to drop unauthenticated mail claiming your domain instead of delivering it. We re-sent your legitimate notification after the change and it still passes SPF, DKIM, and DMARC cleanly — this does not affect your own mail, only impersonators.

### What to watch next

- Keep monitoring the `rua` reports for a week or two to confirm the spoofed volume disappears from delivered mail and that no legitimate source you weren't aware of starts failing.
- If you have other legitimate senders using your domain (marketing platforms, ticketing systems, etc.) that aren't in this pipeline, get them authenticated (SPF include and/or their own aligned DKIM) before this rollout, or their mail will now be rejected too — we saw no evidence of any such sender in your reports, but you know your vendor list better than we do.
- No other defects were found: your SPF record cleanly authorizes only your real sending IP with no lookup-limit or syntax risk, and your DKIM key in DNS matches what your pipeline signs with, selector `mb1`.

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
