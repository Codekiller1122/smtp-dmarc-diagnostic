# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Diagnosis: nothing is broken — no changes made.**

I reproduced the AP manager's exact scenario in the lab (same forwarding relay, `fwd1.alumnimail-forwarding.example` at `203.0.113.77`, same envelope-from) and checked live DNS and the pipeline end to end. Papertrail's authentication is fully healthy:

- **SPF**: one valid record, correctly authorizing your sending IP (`203.0.113.55`).
- **DKIM**: selector `pt1` is signing correctly, and the DNS-published key matches the signing key exactly — no rotation drift, no missing selector.
- **DMARC**: `p=quarantine` is published and, on direct delivery, both SPF and DKIM pass and align.

**What actually happened to the AP manager:** her employer forwards her old alumni-association inbox to her personal mailbox. That forwarding hop resends your message from its own server, which breaks SPF (expected — no third-party forwarder is ever in your SPF record, this is normal and unavoidable). But because the forwarder doesn't touch the message body or signed headers, your DKIM signature still validates, still aligns to your domain, and DMARC still evaluates to an overall **pass**. This week's DMARC aggregate report from Google shows this exact same pattern already occurring at low volume (42 messages via that forwarder, spf=softfail/dkim=pass, disposition=none) alongside your normal traffic (5230 messages, both pass) — so it's pre-existing, not a new regression, and it isn't causing rejections or quarantining on Google's own evaluation.

The "could not be verified" banner and spam-folder placement she saw are a property of the forwarding path and/or her personal mailbox provider's local heuristics, not of your DNS or sending configuration — there is nothing in Papertrail's setup to change to fix it. It also explains why no other client sees this: no other client is receiving your mail through a third-party forwarder.

**Recommended next step (optional, outside DNS):** if this client is high-value, you could ask her IT to point her at the receipt bundle directly on the corporate mailbox instead of the forwarded alumni address, or ask her to mark one message "not spam" once to retrain her mailbox's local filter — but this is a mailbox-side action, not a Papertrail fix.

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

1. ✅ No changes: Authentication is healthy: SPF, DKIM, and DMARC are all correctly configured for papertrail-receipts.example (single SPF record authorizing the sending IP, DKIM selector pt1 published and matching the signing key, DMARC p=quarantine present). Live send_test_mail and run_check_suite both return allGreen with dmarc=pass. The AP manager's report is explained by her mailbox setup, not the sender's config: her IT forwards her old alumni-association address to her personal mailbox, and that forwarder (fwd1.alumnimail-forwarding.example, 203.0.113.77) resends the message from its own IP, which breaks SPF (softfail, since the forwarder isn't in Papertrail's SPF record — expected, as no forwarder ever is). Because the forwarder does not modify the body/headers, the original DKIM signature survives and still validates and aligns, so DMARC evaluates to an overall pass exactly per RFC 7489 (aligned DKIM is sufficient). This exact pattern (203.0.113.77, dkim=pass, spf=softfail, disposition=none) is already visible in this week's own DMARC aggregate report, confirming it is pre-existing and does not affect the 5230 messages sent through the direct/expected path (203.0.113.55, both spf and dkim pass). No other clients are affected because no other client is forwarding mail through a third-party relay. Any spam-folder placement or verification banner she sees is a property of that forwarding path/mailbox provider, not of Papertrail's authentication, and is not something a DNS or pipeline change on Papertrail's side can fix.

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
