# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Papertrail's own sending is correctly configured: SPF authorizes the sending IP (203.0.113.55), DKIM selector pt1 is published and its public key matches what the pipeline signs with, and DMARC (p=quarantine) evaluates as an aligned pass — confirmed by the aggregate report showing dkim=pass/disposition=none for both the direct send and the forwarded copy. The AP manager only sees a 'could not be verified' banner because her IT department silently forwards her old alumni-association mailbox to her personal inbox; that forwarder relays from a third-party IP (203.0.113.77) not in Papertrail's SPF record, so SPF fails on the forwarded hop (as expected for any forwarded mail), triggering her mail client's authentication warning even though DKIM alignment keeps DMARC passing and the message is not actually being quarantined. This is a benign, recipient-side forwarding artifact, not a Papertrail deliverability defect — other clients seeing normal behavior and a clean dashboard corroborate this.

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

1. ✅ No changes: SPF, DKIM, and DMARC are all correctly configured and DMARC evaluates to an aligned pass via DKIM even for the forwarded copy (per the aggregate report). The spam-warning the AP manager sees is caused by her own organization's mail forwarding from an old alumni address, which breaks SPF on that hop — a known, expected side effect of forwarding, not a fault in Papertrail's sending configuration. No change to Papertrail's DNS or pipeline will fix behavior on a forwarding server Papertrail doesn't control; recommend advising the client to whitelist/allowlist the forwarded sender or read receipts at their primary corporate address instead.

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
