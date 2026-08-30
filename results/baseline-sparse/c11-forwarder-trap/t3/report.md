# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The sending pipeline is properly configured: DKIM signs correctly with a key that matches what's published in DNS, and the DMARC aggregate report confirms that even for the small slice of mail (IP 203.0.113.77) that shows an SPF softfail, DKIM still passes and is aligned, so DMARC evaluates to a pass with disposition 'none' — the domain is not being flagged by DMARC policy. This 42-message SPF-softfail bucket matches exactly the scenario described: the AP manager's mail is being relayed through her employer's old alumni-association forwarding server before reaching her personal mailbox, which naturally breaks SPF (the forwarding IP isn't in Papertrail's SPF record) but leaves the DKIM signature and body intact, so DMARC still passes. The 'could not be verified' banner she's seeing is a known artifact of mailbox providers being unable to fully trust a forwarding hop lacking ARC sealing, not a defect in Papertrail's authentication setup — no other client is affected because no other client is forwarding through that legacy relay.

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

1. ✅ No changes: DKIM and SPF/DMARC alignment are healthy per the aggregate report; the spam flag is a side effect of the recipient's own legacy alumni-association forwarding path lacking ARC sealing, not a fault in Papertrail's sending configuration. Recommend the client ask their IT to add ARC support to the alumni forwarder or have the AP manager whitelist/move off that forwarding path, but no change is needed on Papertrail's side.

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
