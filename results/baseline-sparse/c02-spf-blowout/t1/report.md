# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The SPF record has accumulated an `include:` mechanism from every vendor added over two years (HelpdeskHQ, CRMCloud, BillingBot, MailRelay Pro) without ever removing unused ones, pushing the total DNS lookup count past RFC 7208's 10-lookup ceiling — this is exactly why Microsoft reports `spf=permerror` (a PermError is treated as a hard fail, not neutral) and why the message went to junk. Because DKIM was never turned on for the sending pipeline, there is no second authentication path to fall back on, so DMARC has nothing to pass on and the mail is completely unauthenticated at Microsoft even though `p=none` means it isn't outright rejected yet. Fix requires flattening/pruning the SPF record to only the services that actually send as trailforge.example, and finally enabling DKIM signing on the MailRelay Pro pipeline.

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

1. ✅ TXT at trailforge.example set to ["v=spf1 include:spf.mailrelay-pro.example -all"]
2. ✅ DKIM signing enabled for d=trailforge.example s=mailrelay; public key published at mailrelay._domainkey.trailforge.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | trailforge.example |
| DKIM | `pass` | d=trailforge.example s=mailrelay (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for trailforge.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://trailforge.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:trailforge.example | ✅ | 1 SPF record at trailforge.example |

**Overall:** ❌ still failing: spf=permerror

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: permerror (mx.recipient-corp.example: permanent error in processing during lookup of orders@trailforge.example: no SPF records found for
 spf.mailrelay-pro.example) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@trailforge.example header.s=mailrelay header.a=rsa-sha256 header.b=ObJGrnHE;
 spf=permerror (mx.recipient-corp.example: permanent error in processing during lookup of orders@trailforge.example: no SPF records found for
 spf.mailrelay-pro.example) smtp.mailfrom=orders@trailforge.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
