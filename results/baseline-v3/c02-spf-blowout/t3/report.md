# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Your SPF record is technically correct syntax-wise, but stacking every vendor's include (HelpdeskHQ→2 sub-includes, CRMCloud→3, BillingBot→2, plus MailRelay Pro) adds up to 11 DNS lookups, one over RFC 7208's 10-lookup ceiling — so validators return 'permerror' and treat SPF as failed even though MailRelay Pro's IP is technically listed. Because you've also never turned on DKIM, there is no second authentication method to fall back on, so DMARC has nothing to pass on and Microsoft is dispositioning your mail as unauthenticated (currently p=none, so it's junked rather than rejected — but that will get worse as reputation erodes). Fix requires collapsing the SPF chain to well under 10 lookups and enabling DKIM signing aligned to trailforge.example. List-Unsubscribe/One-Click headers are already present and correctly formed, so no bulk-sender defect there.

**Defect codes:** `SPF_LOOKUP_LIMIT`, `DKIM_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | trailforge.example |
| DKIM | `none` | d= s= (not aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain trailforge.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://trailforge.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:trailforge.example | ✅ | 1 SPF record at trailforge.example |

## Changes applied (in the sandbox)

1. ✅ TXT at trailforge.example set to ["v=spf1 ip4:192.0.2.10 ip4:192.0.2.11 ip4:192.0.2.20 ip4:192.0.2.30 ip4:192.0.2.31 ip4:192.0.2.32 ip4:192.0.2.40 ip4:192.0.2.41 ip4:198.51.100.10 ~all"]
2. ✅ DKIM signing enabled for d=trailforge.example s=mrp1; public key published at mrp1._domainkey.trailforge.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | trailforge.example |
| DKIM | `pass` | d=trailforge.example s=mrp1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for trailforge.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://trailforge.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:trailforge.example | ✅ | 1 SPF record at trailforge.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@trailforge.example header.s=mrp1 header.a=rsa-sha256 header.b=jw99ZSXJ;
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
