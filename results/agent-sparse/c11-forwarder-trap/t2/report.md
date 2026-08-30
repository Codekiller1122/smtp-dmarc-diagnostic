# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Diagnosis: no defect found — nothing to change.**

We ran Papertrail's current configuration through the full authentication check suite and it comes back all-green: SPF, DKIM, and DMARC are all correctly set up for your real sending infrastructure (IP 203.0.113.55). DKIM selector `pt1`'s DNS key matches your signing key exactly, and DMARC (p=quarantine) evaluates to an overall **pass**.

The AP manager's specific case is explained by a detail from the call, not a misconfiguration: her company's IT department forwards her mail from an old alumni-association address into her personal mailbox (via `fwd1.alumnimail-forwarding.example`, IP `203.0.113.77`). Mail forwarding inherently breaks SPF — the forwarding server isn't (and shouldn't be) listed in your SPF record, so SPF shows `softfail` for that hop. That's expected and not fixable by changing your SPF record (adding a client's personal forwarder to your SPF record would be both wrong and unmaintainable).

Critically, forwarding does **not** touch your DKIM signature or the message body, so DKIM still passes and is aligned with your From domain — which is enough to satisfy DMARC on its own. We confirmed this two ways:
1. A live test through your pipeline shows `dkim=pass (aligned) / dmarc=pass` even while `spf=softfail`, using the same forwarder IP/hostname the AP manager's mail traverses.
2. This week's Google aggregate DMARC report shows the same IP (203.0.113.77, 42 messages) with `spf=softfail, dkim=pass`, and a disposition of `none` — i.e., Google did not quarantine it either.

**What this means for you:** the spam-folder placement and "could not be verified" banner she's seeing come from her personal webmail provider's own handling of mail arriving via a third-party forwarder — not from anything broken in Papertrail's sending setup. There is nothing to change on your end. If you want to help her directly, the actionable fix is on her side: ask her IT/mailbox admin to allowlist Papertrail's sending domain, or have her read receipts at the corporate address directly rather than via the old alumni forwarder.

No configuration changes were made — the check suite was already green before we touched anything.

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

1. ✅ No changes: run_check_suite is allGreen with zero failures on the pipeline as-is: SPF is a single, syntactically valid record covering the real sending IP (203.0.113.55); DKIM selector pt1's DNS public key byte-for-byte matches the signing key in pipeline.json and verifies (dkim=pass, aligned); DMARC (p=quarantine) evaluates to an overall pass because the aligned DKIM signature satisfies it. The one SPF softfail observed (203.0.113.77, HELO fwd1.alumnimail-forwarding.example) is the AP manager's own IT-run mail forwarder relaying her mail to her personal mailbox — forwarders inherently break SPF (they aren't in anyone's SPF record) but leave the DKIM signature and body untouched, so DMARC still passes via DKIM alignment, matching the disposition=none seen for that same IP in the Google aggregate report (42 msgs, spf=softfail/dkim=pass, not quarantined). Nothing in the sender's own configuration is broken; the spam placement she sees is a side effect of her personal webmail provider's handling of forwarded mail, not a Papertrail defect.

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
