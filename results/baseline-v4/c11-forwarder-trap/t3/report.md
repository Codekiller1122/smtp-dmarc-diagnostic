# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Papertrail's own sending configuration is healthy: SPF authorizes the sending IP (203.0.113.55), DKIM selector pt1 is correctly published and matches the pipeline's signing key, and DMARC (p=quarantine) is passing via aligned DKIM — confirmed by this week's Google aggregate report, which shows disposition=none for all traffic, including the 42 messages relayed through the AP manager's alumni-association forwarder (SPF softfails there because the forwarder's IP 203.0.113.77 isn't in Papertrail's SPF record, but DKIM still passes and aligns, so DMARC passes overall). The spam placement she's seeing is happening after DMARC evaluation, most likely because the alumni-association forwarder rewrites/relays the mail in a way Gmail's own reputation/anti-spoofing heuristics don't fully trust (a common consequence of legacy forwarding without ARC), not because of anything wrong in Papertrail's DNS or pipeline. This is an artifact of the recipient's forwarding setup, not a sender-side deliverability defect.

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

1. ✅ No changes: SPF, DKIM, and DMARC are all correctly configured and passing in aggregate (disposition=none) for real traffic, including the forwarded copies. The softfail seen for the forwarder IP does not break DMARC because DKIM alignment covers it. The spam-folder placement is a downstream effect of the recipient's legacy alumni-association forwarding (no ARC preservation) and should be addressed by asking the client's IT team to either add ARC support/allowlisting on their forwarder or have the AP manager read mail from the corporate mailbox directly — no change to Papertrail's sending configuration is warranted.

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
