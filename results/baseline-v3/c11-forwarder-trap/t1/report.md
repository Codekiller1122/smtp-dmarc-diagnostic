# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Papertrail's own sending config is healthy: SPF for papertrail-receipts.example correctly authorizes the real sending IP (203.0.113.55), DKIM selector pt1 is properly published and matches the signing key, and DMARC (p=quarantine, aligned relaxed) passes on the vast majority of traffic per the aggregate report. The one affected client has IT-side forwarding from an old alumni-association address into her personal mailbox; that forwarding hop (fwd1.alumnimail-forwarding.example, 203.0.113.77) rewrites the envelope path so SPF softfails on the ~42 forwarded messages, but the DKIM signature still verifies and remains aligned, so DMARC still evaluates to 'pass' (disposition=none) even for the forwarded copies. The 'could not be verified' banner she sees is a downstream artifact of her personal mailbox/forwarder not preserving or trusting the original authentication (no ARC seal), not a defect in Papertrail's domain, SPF, DKIM, or DMARC setup. This is the classic forwarding-breaks-SPF scenario where DKIM keeps DMARC intact, so no sender-side change is warranted.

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

1. ✅ No changes: SPF, DKIM, and DMARC are all correctly configured and passing (DMARC disposition=none) for essentially all mail, including the forwarded copies via DKIM alignment; the spam banner originates from the recipient's personal-mailbox forwarding path lacking ARC, which is outside Papertrail's sending infrastructure and not fixable via DNS/pipeline changes. Recommend the client's IT team enable ARC sealing on their forwarder or have the AP manager whitelist/allowlist the sender instead.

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
