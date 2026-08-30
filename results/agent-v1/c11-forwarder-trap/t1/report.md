# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Bottom line: nothing to fix on Papertrail's side

I reproduced the AP manager's exact delivery path in the lab (same forwarding host, same IP she's actually being relayed through) and ran the full authentication + deliverability audit against your live DNS and pipeline. Everything checks out green:

- **SPF**: passes for your normal sending path (203.0.113.55). It shows softfail only on mail that has been re-routed through her company's forwarder (fwd1.alumnimail-forwarding.example), because that forwarder relays from a different IP than yours — this is *expected* and unavoidable behavior any time a message is forwarded, not a misconfiguration.
- **DKIM**: passes on every message, including the forwarded copies — forwarding doesn't touch the signed headers or body, so the signature stays valid, and it correctly matches (`d=papertrail-receipts.example`) your published key `pt1._domainkey.papertrail-receipts.example`.
- **DMARC**: because DKIM is aligned and passing, DMARC evaluates to **pass** even on the forwarded path. Your own aggregate report from Google (this week) confirms it: the 42 messages that went through her forwarder show `dmarc` disposition **`none`** — Google is not sending that mail to spam or quarantine.

**So what is she actually seeing?** The "could not be verified" banner is a per-message warning some webmail clients display client-side whenever a message arrives via a third-party forwarder that doesn't attach an ARC (Authenticated Received Chain) header set — it's the forwarder's presentation choice, not a DMARC/spam-folder action, and it isn't something your DNS or sending configuration can turn off. It only shows up for her because her company forwards her mail to a personal alumni-association address; every other client receiving your mail directly sees no such warning, which matches what your dashboard already shows.

**Recommended next step**: point her IT team at their forwarding setup (fwd1.alumnimail-forwarding.example) and ask whether it can add ARC headers — that's the standard fix for "verification" banners on forwarded mail, and it's on the forwarding operator's side, not yours. I'd avoid loosening your SPF or DMARC policy to chase this — doing so would reduce your protection against real spoofing without changing what she sees, since the actual DMARC evaluation already passes.

No DNS records or pipeline settings were changed.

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

1. ✅ No changes: The sending pipeline and DNS zone are configured correctly: run_check_suite is all-green and send_test_mail confirms DMARC passes via an aligned, verified DKIM signature. The AP manager's report is explained by her mailbox's forwarding setup (fwd1.alumnimail-forwarding.example, IP 203.0.113.77) — forwarding relays from an IP not in Papertrail's SPF record, so SPF softfails for that path, exactly as RFC 7208 forwarding behavior predicts and as evidence/dmarc-reports/google-2026-08-14.xml already shows (42 msgs from 203.0.113.77: spf=softfail, dkim=pass, disposition=none). Because DKIM is untouched by forwarding and is properly aligned (d=papertrail-receipts.example matches the From: domain), DMARC still evaluates to pass and the aggregate report confirms disposition=none — Google is not quarantining this mail. No DNS or pipeline change is warranted; changing anything (e.g. loosening SPF or DMARC policy) would weaken protection without fixing a problem that doesn't exist in the sender's configuration. The visible "could not be verified" banner she sees is a per-message client-side warning some webmail UIs show for mail relayed through a third-party forwarder lacking ARC, not a DMARC-driven spam placement — that experience should be raised with her IT/forwarding provider, not fixed on Papertrail's side.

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
