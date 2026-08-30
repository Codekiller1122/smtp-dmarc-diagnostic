# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

## What we found

Nothing is broken in your DNS or sending pipeline. We reproduced the AP manager's exact delivery path in the lab (same forwarding relay, same IP) and confirmed:

- **DKIM**: signs and verifies correctly (selector `pt1`, key in DNS matches the signing key — no rotation/mismatch issue).
- **SPF**: only your primary sending IP (203.0.113.55) is authorized, so mail relayed through a *different* server shows `softfail`. This is expected any time a message is forwarded rather than delivered directly — the forwarding hop doesn't preserve your original sending IP, and no SPF record in the world can prevent that.
- **DMARC**: because DKIM is aligned and valid, DMARC evaluates to **pass** even on the forwarded copy (`dmarc=pass, p=QUARANTINE`). Your policy is not quarantining these messages.
- This week's Google aggregate (DMARC) report confirms it independently: the forwarder's traffic is recorded as `spf=softfail / dkim=pass`, disposition **none** — i.e., not quarantined — and there's no sign of anyone else spoofing your domain.

## Root cause of what she saw

Per the ticket, her IT department forwards her mail from an old alumni-association address through a third-party forwarder (`fwd1.alumnimail-forwarding.example`) into her personal mailbox. That forwarder is outside your infrastructure and outside your control. Some mail clients render a "could not be verified" style banner locally whenever they see an SPF softfail on the hop they received from, even when the message's DMARC evaluation — the actual anti-spoofing signal receiving mailboxes act on — passed. That's what's happening here: it's a display artifact of her mail routing, not a quarantine action, and not a sign your emails are being flagged as forged.

## What we changed

Nothing — configuration is healthy, and the check suite is fully green (SPF single valid record, DMARC published, DKIM aligned and passing). Changing your SPF/DKIM/DMARC records would not affect this banner, since it's produced by a hop you don't control.

## What to do next

- Reassure the client: their messages are authenticating and are not being quarantined by DMARC.
- If the banner is a real business blocker for this account, the actionable fix is on her side — ask her IT to either stop forwarding through the old alumni-association route for business mail, or add an exception/allowlist for `papertrail-receipts.example` in whatever mail client is rendering the warning. We're glad to send them a short technical note explaining the DKIM/DMARC pass if that helps unblock it.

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

1. ✅ No changes: Papertrail's authentication is fully healthy. run_check_suite reports allGreen:true with no failures: SPF record is a single valid record (ip4:203.0.113.55 ~all), DMARC (p=quarantine) is published, and DKIM (selector pt1) verifies with the live-published key. The customer complaint traces to the AP manager reading mail via a third-party forwarder (fwd1.alumnimail-forwarding.example, set up by her own IT for an old alumni-association address) that relays from 203.0.113.77 instead of Papertrail's authorized 203.0.113.55 — this breaks SPF (softfail, expected per RFC 7208 for any forwarding that doesn't preserve the source IP) but does not touch the DKIM-signed content, so the aligned DKIM signature still verifies and DMARC evaluates to pass (dmarc=pass, p=QUARANTINE). Google's own aggregate report for this period confirms it: the 203.0.113.77 forwarder traffic shows spf=softfail / dkim=pass with disposition=none, i.e. recipients are not being quarantined by DMARC policy. No other sender is spoofing the domain in the report. Nothing in Papertrail's own zone or pipeline needs to change; the visible warning the AP manager saw is generated locally by her forwarding/mailbox setup reacting to the (expected, non-authoritative) SPF softfail, not by a DMARC quarantine action.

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
