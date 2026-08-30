# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The bank's own authentication is genuinely healthy: mail from 203.0.113.20 passes both SPF and DKIM in alignment with the From domain, exactly as their IT provider found. The problem is that the published DMARC policy is p=none, so when other IPs (192.0.2.66, 192.0.2.109) send mail spoofing 'meridian-bank.example' in the From header and fail both SPF and DKIM, receiving mailboxes (Google, Yahoo) are still told to take no action — disposition=none — and the phishing lands in customer inboxes despite failing every check. Moving from p=none to p=quarantine/p=reject is what actually blocks the spoofed traffic the aggregate reports already show at high volume (tens of thousands of messages failing alignment).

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

1. ✅ TXT at _dmarc.meridian-bank.example set to ["v=DMARC1; p=reject; sp=reject; adkim=r; aspf=r; pct=100; rua=mailto:dmarc-reports@meridian-bank.example"]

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
