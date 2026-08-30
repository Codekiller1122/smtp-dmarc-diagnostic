# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Your own DMARC aggregate data shows the mail server currently used by the dashboard pipeline (203.0.113.77 — the exact IP in your sending config) fails SPF (softfail), while your legacy sending IP (203.0.113.55) passes; this means your SPF record was never updated to authorize the newer production sending infrastructure. Because DKIM still passes and is aligned, DMARC technically passes overall so bulk deliverability looks fine on your dashboard — but any mailbox provider or forwarding hop that weighs the SPF check (as her alumni-forwarding path does) will show an unverified-sender warning for that portion of traffic. The AP manager's personal-mailbox complaint is amplified by her using a forwarded alumni address (which independently breaks SPF alignment through no fault of yours), but the underlying, fixable problem is that your own SPF record doesn't cover the IP you're actually sending receipts from today.

**Defect codes:** `SPF_MISSING_INCLUDE`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | papertrail-receipts.example |
| DKIM | `pass` | d=papertrail-receipts.example s=pt1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for papertrail-receipts.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:papertrail-receipts.example | ✅ | 1 SPF record at papertrail-receipts.example |

## Changes applied (in the sandbox)

1. ✅ TXT at papertrail-receipts.example set to ["v=spf1 ip4:203.0.113.55 ip4:203.0.113.77 -all"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | papertrail-receipts.example |
| DKIM | `pass` | d=papertrail-receipts.example s=pt1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for papertrail-receipts.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:papertrail-receipts.example | ✅ | 1 SPF record at papertrail-receipts.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of receipts@papertrail-receipts.example designates 203.0.113.77 as permitted sender)
 client-ip=203.0.113.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@papertrail-receipts.example header.s=pt1 header.a=rsa-sha256 header.b=Jp4d5XB4;
 spf=pass (mx.recipient-corp.example: domain of receipts@papertrail-receipts.example designates 203.0.113.77 as permitted sender)
 smtp.mailfrom=receipts@papertrail-receipts.example smtp.helo=fwd1.alumnimail-forwarding.example;
 dmarc=pass (p=QUARANTINE) header.from=papertrail-receipts.example header.d=papertrail-receipts.example
```

</details>
