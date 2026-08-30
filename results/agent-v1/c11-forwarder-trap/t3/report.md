# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Bottom line: nothing in your sending setup is broken — no changes were made.**

What we found: your DKIM signing (selector `pt1`) and DMARC policy are both configured correctly and pass on every message we tested, including a replay of the exact "show original" the AP manager sent you. Her copy came in over a forwarding hop (`fwd1.alumnimail-forwarding.example`) that her own IT team set up to route her old alumni-association address into her personal mailbox. That forwarder's IP isn't one of yours, so SPF fails on that specific hop — but that's expected for any forwarded mail from any sender, not something wrong with Papertrail. Because your DKIM signature stays intact through the forward (the forwarder didn't touch the body or headers) and DKIM is aligned with your From domain, DMARC still authenticates the message as genuinely from you (`dmarc=pass`).

We also checked this week's Gmail DMARC aggregate report: your normal sending IP shows 5,230 messages passing SPF and DKIM cleanly, and there's no sign of anyone spoofing your domain. The 42 messages from the forwarding IP show the same SPF-softfail/DKIM-pass pattern, and none were quarantined or rejected — confirming this is an isolated, cosmetic side effect of one recipient's personal forwarding rule, not a systemic deliverability problem.

**What to tell the client:** ask their AP manager (or her IT team) to either (a) whitelist/mark-as-safe the forwarded messages in her personal mailbox, since the "could not be verified" banner is a low-confidence heuristic some providers apply to third-party-forwarded mail regardless of DKIM/DMARC results, or (b) simply have receipts delivered to her corporate address directly rather than through the alumni forwarder. There's no DNS or pipeline change on your end to make — your authentication is already solid, and changing anything (e.g., loosening SPF or DMARC policy) would weaken your protection without fixing this recipient-side quirk.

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

1. ✅ No changes: Full authentication chain is healthy: DKIM (selector pt1) is correctly published and verifies (dkim=pass, aligned), so DMARC passes (p=quarantine) on every send. The AP manager's client-side mail forwarding (fwd1.alumnimail-forwarding.example, IP 203.0.113.77) causes an expected SPF softfail on that one hop because the forwarder isn't Papertrail's sending IP — this is normal forwarding behavior, not a sender misconfiguration, and DKIM alignment keeps DMARC passing regardless. run_check_suite reports allGreen with zero failures, and the DMARC aggregate report shows no unauthorized/spoofed traffic. No changes made.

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
