# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Your own IT provider is right that SPF and DKIM pass for legitimate mail from 203.0.113.20 — and the DMARC aggregate reports confirm it (dkim=pass, spf=pass, correctly aligned). The problem is that your DMARC policy is published as p=none: the same reports show tens of thousands of messages from unauthorized IPs (192.0.2.66, 192.0.2.109) failing both SPF and DKIM while using your exact From domain, yet the policy_evaluated disposition for every record is 'none' because p=none only requests monitoring, not enforcement. Receiving mailboxes see these unauthenticated spoofed messages, have no DMARC policy telling them to block/quarantine, and deliver them straight to your customers' inboxes — that's the phishing they forwarded you. Moving to p=quarantine (and ultimately p=reject) once you've confirmed all legitimate senders are covered will make receivers actually discard this spoofed mail.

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

1. ✅ TXT at _dmarc.meridian-bank.example set to ["v=DMARC1; p=reject; sp=reject; pct=100; adkim=r; aspf=r; rua=mailto:dmarc-agg@meridian-bank.example; ruf=mailto:dmarc-forensic@meridian-bank.example"]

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
