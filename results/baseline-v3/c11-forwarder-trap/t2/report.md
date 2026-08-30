# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Papertrail's own authentication is healthy: SPF (ip4:203.0.113.55 ~all), DKIM (selector pt1, key in DNS matches the signing key), and DMARC (p=quarantine, aligned) all pass for the vast majority of mail (5,230 msgs, spf=pass/dkim=pass/disposition=none per the Google aggregate report). This one client's mail is being forwarded through an old alumni-association forwarding relay (fwd1.alumnimail-forwarding.example, 203.0.113.77) before reaching her personal mailbox; that relay isn't authorized in Papertrail's SPF record and doesn't rewrite the return-path (no SRS), so SPF softfails on that hop — but the DKIM signature survives forwarding untouched and still passes and aligns, so DMARC still evaluates to an overall pass (disposition=none) even for this traffic. The 'could not be verified' banner she sees is therefore coming from quirks/limitations of that legacy forwarding infrastructure (not adding ARC, possibly triggering local heuristics) rather than from any misconfiguration in Papertrail's sending pipeline. This is the classic benign forwarding-breaks-SPF-but-DKIM-saves-DMARC scenario, and it does not affect any other client because they aren't routing through that same forwarder.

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

1. ✅ No changes: Papertrail's SPF, DKIM, and DMARC are correctly configured and passing in aggregate; the spam-folder banner traces to the client's own legacy alumni-association forwarding relay lacking SRS/ARC, which is outside Papertrail's sending pipeline and not fixable via any change to Papertrail's DNS or pipeline config. Recommend the client's IT either add an SPF-compliant SRS rewrite / ARC-seal at their forwarder, or have the AP manager receive mail directly at her corporate address instead of via the old alumni forwarder.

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
