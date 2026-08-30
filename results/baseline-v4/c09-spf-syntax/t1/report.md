# Deliverability diagnosis — c09-spf-syntax

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

During the DNS 'cleanup' the SPF mechanism for gearbox-parts.example was mistyped as 'ipv4:203.0.113.40' instead of the valid 'ip4:203.0.113.40', making the whole record malformed and producing a permerror — exactly the '550 SPF check failed - permanent error' bounce and the permerror seen in the Microsoft DMARC report. Separately, the sending pipeline isn't DKIM-signing messages at all (dkim: [] and no DKIM-Signature header), so with SPF broken there is no fallback authentication and DMARC fails entirely, sending mail to junk/bounces even though the DMARC policy is only p=none. The unrelated bounce.mailrelay-pro.example/_spf.blastwave.example TXT records are leftover and not referenced by your domain's SPF, so they aren't part of the problem. Fixing the SPF typo and turning on DKIM signing will restore an aligned pass for both mechanisms.

**Defect codes:** `SPF_SYNTAX_ERROR`, `DKIM_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | gearbox-parts.example |
| DKIM | `none` | d= s= (not aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain gearbox-parts.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:gearbox-parts.example | ✅ | 1 SPF record at gearbox-parts.example |

## Changes applied (in the sandbox)

_No changes were applied._

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | gearbox-parts.example |
| DKIM | `none` | d= s= (not aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain gearbox-parts.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:gearbox-parts.example | ✅ | 1 SPF record at gearbox-parts.example |

**Overall:** ❌ still failing: dmarc=fail, spf=permerror, AUTH_ALIGNED_PASS

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: permerror (mx.recipient-corp.example: permanent error in processing during lookup of receipts@gearbox-parts.example: Unknown mechanism ipv4)
 client-ip=203.0.113.40;
Authentication-Results: mx.recipient-corp.example;
 dkim=none (message not signed);
 spf=permerror (mx.recipient-corp.example: permanent error in processing during lookup of receipts@gearbox-parts.example: Unknown mechanism ipv4)
 smtp.mailfrom=receipts@gearbox-parts.example smtp.helo=mail.gearbox-parts.example;
 dmarc=fail (p=NONE) header.from=gearbox-parts.example header.d=gearbox-parts.example
```

</details>
