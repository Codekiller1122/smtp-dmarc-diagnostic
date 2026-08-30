# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Every vendor's "just add our include" advice was individually correct, but they stacked up: your SPF record chained through 4 top-level vendor includes, and three of those vendors (HelpdeskHQ, CRMCloud, BillingBot) each fan out to their own regional sub-includes. Counting it out, evaluating your record takes **11 DNS lookups**, one more than the hard limit (10) the SPF standard allows. Once that limit is crossed, receivers don't "softfail" — they return **PermError**, which is exactly the bounce text you saw and why Outlook/Microsoft started junking the mail. Your DMARC report confirms this: all 640 messages it saw came from your real MailRelay Pro IP (198.51.100.10), but every one showed `spf=permerror`, and none of it was spoofing from elsewhere.

Separately — confirmed via a test send — your pipeline was **not DKIM-signing at all**. That's why MailRelay's nagging turned out to matter: with SPF broken, there was no backup signature to keep DMARC (and thus inbox placement) passing.

### What we changed

1. **Flattened the SPF record.** Replaced the four nested vendor `include:` chains with the underlying sending IPs directly (`ip4:` mechanisms don't count against the lookup limit), authorizing the exact same senders in 0 lookups instead of 11:
   `v=spf1 ip4:192.0.2.10 ip4:192.0.2.11 ip4:192.0.2.20 ip4:192.0.2.30 ip4:192.0.2.31 ip4:192.0.2.32 ip4:192.0.2.40 ip4:192.0.2.41 ip4:198.51.100.10 ~all`
2. **Turned on DKIM signing** for `trailforge.example` with selector `mrp1`; the public key is now published at `mrp1._domainkey.trailforge.example` and MailRelay Pro is signing outbound mail.

Verified with a live test send and the full check suite: SPF now passes, DKIM passes and is aligned to your From domain, and DMARC passes. All bulk-sender checks (List-Unsubscribe + RFC 8058 one-click) were already correctly configured — no change needed there.

### What to watch

- **Any new vendor** you onboard: don't add another raw `include:` to trailforge.example — you have no lookup headroom left for growth via that pattern. Ask the vendor for their sending IP ranges and add `ip4:`/`ip6:` mechanisms instead, or track total lookups with an SPF checker before publishing.
- **If a vendor rotates IPs**, you'll need to update the flattened list manually since it's no longer a live `include:` pointer — worth a calendar reminder to re-sync ranges every 6–12 months, or ask vendors for a stable include once your budget allows re-adding one back.
- Your DMARC policy is still `p=none` (monitor-only). Now that both SPF and DKIM pass in alignment, you can plan a staged move to `p=quarantine` and then `p=enforce` once a few weeks of clean aggregate reports confirm nothing legitimate is failing.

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
 dkim=pass header.i=@trailforge.example header.s=mrp1 header.a=rsa-sha256 header.b=RK+kQ6SE;
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
