# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Your authentication setup is healthy: SPF (`ip4:203.0.113.55 ~all`), DKIM (selector pt1, key in DNS matches the signing key), and DMARC (p=quarantine, relaxed alignment) are all correctly configured, and the DMARC aggregate report confirms the vast majority of mail passes both SPF and DKIM with disposition 'none'. The AP manager's copy failed SPF only because her employer forwards her mail from an old alumni-association address through fwd1.alumnimail-forwarding.example — a third-party relay not under your control, which is the classic and expected way forwarding breaks SPF (envelope sender/IP no longer matches). Because the message was not modified in transit, your DKIM signature still verifies and is aligned (d=papertrail-receipts.example matches the From domain), so DMARC still evaluates to an overall pass — nothing in your config is broken. The spam banner she saw is a downstream heuristic of her personal mailbox provider reacting to the forwarding hop, not a deliverability defect on Papertrail's side; recommend she add your sending domain to her contacts/allow-list or have IT deliver to her corporate inbox directly instead of forwarding to a personal account.

**Defect codes:** `NONE`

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

1. ✅ No changes: SPF, DKIM, and DMARC are correctly configured and passing for all normal delivery paths. The customer's isolated failure is caused by mail forwarding at the recipient's mailbox (breaking SPF, a well-known and unavoidable side effect of forwarding), while DKIM alignment still lets DMARC pass — this is a benign, expected behavior and not a sender-side misconfiguration.

## State after remediation — verified by re-sending mail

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

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: softfail (mx.recipient-corp.example: domain of transitioning receipts@papertrail-receipts.example does not designate 203.0.113.77 as permitted
 sender) client-ip=203.0.113.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@papertrail-receipts.example header.s=pt1 header.a=rsa-sha256 header.b=Jp4d5XB4;
 spf=softfail (mx.recipient-corp.example: domain of transitioning receipts@papertrail-receipts.example does not designate 203.0.113.77 as permitted sender)
 smtp.mailfrom=receipts@papertrail-receipts.example smtp.helo=fwd1.alumnimail-forwarding.example;
 dmarc=pass (p=QUARANTINE) header.from=papertrail-receipts.example header.d=papertrail-receipts.example
```

</details>
