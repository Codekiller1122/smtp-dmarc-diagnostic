# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

**1. SPF PermError from too many DNS lookups (the bounce cause).** Each vendor's "add our include" instruction was correct on its own, but SPF evaluation follows every nested include, and your four vendors' records chained together to **11 DNS lookups** — one over the RFC 7208 hard limit of 10. When that limit is exceeded, receiving mail servers (Microsoft included) are required to treat the entire SPF check as a **PermError**, which most DMARC-enforcing mailbox providers score as an outright SPF failure — even though your real sending IP (MailRelay Pro, 198.51.100.10) was in fact listed. This is exactly the "SPF PermError" bounce you saw, and it matches your attached Microsoft DMARC report, which shows your legitimate MailRelay traffic failing SPF for this reason.

**2. No DKIM signing at all.** You mentioned MailRelay Pro kept nagging you to turn DKIM on and you'd treated it as optional. With SPF alone on the edge of its lookup budget, DKIM would have been your safety net — a second, independent way to authenticate that doesn't depend on counting includes. With DKIM absent, the SPF PermError had nothing to fall back on, so DMARC failed outright and Microsoft junked the mail.

Your DMARC policy (`p=none`), List-Unsubscribe header, and one-click unsubscribe support were all already correctly configured — no issues there.

### What was changed and verified

- **Flattened the SPF record.** Replaced the nested vendor `include:` chain with the underlying IP addresses those includes ultimately resolved to (HelpdeskHQ's two pools, CRMCloud's three pools, BillingBot's two pools, and MailRelay Pro), publishing them directly on `trailforge.example`'s SPF record. This authorizes exactly the same senders as before, at **zero DNS lookups** instead of 11 — comfortably under the limit with room for future growth. Re-sent test mail confirmed `spf=pass`.
- **Enabled DKIM signing** for `trailforge.example` (selector `mrp1`) and published the public key. Re-sent test mail confirmed `dkim=pass`, aligned.
- **Confirmed DMARC now passes** (`dmarc=pass`, aligned on both SPF and DKIM), and the full deliverability check suite is all-green.

### What to watch next

- **Flattened SPF is a snapshot, not a subscription.** If any of your four vendors rotates or adds sending IP ranges, your SPF record won't automatically pick that up — you'll need to update the IP list manually. Ask each vendor for their current IP ranges periodically, or consider a commercial SPF-flattening/monitoring service if the manual upkeep becomes a burden.
- **Move DMARC from `p=none` toward `p=quarantine`** once you've watched a couple of weeks of clean aggregate reports with SPF and DKIM both passing — `p=none` currently means DMARC is only monitoring, not protecting the domain from lookalike spoofing.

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
 dkim=pass header.i=@trailforge.example header.s=mrp1 header.a=rsa-sha256 header.b="f/W+I/uT";
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
