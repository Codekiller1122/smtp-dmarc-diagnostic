# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

**1. SPF was hitting the 10-lookup ceiling (root cause of the "SPF PermError" bounce).** Every vendor's "just add our include" advice was correct in isolation, but they stack: HelpdeskHQ, CRMCloud, and BillingBot each fan out into 2-3 more DNS lookups behind the scenes, and your combined SPF record needed **11 lookups** to fully resolve — one over the hard RFC limit of 10. Once that limit is crossed, mail servers don't "fail closed" gracefully, they return `permerror` — which Outlook/Microsoft treats as a full SPF failure, regardless of whether MailRelay Pro's IP was genuinely authorized (it was). That's the exact bounce you saw, and it's what an online checker was flagging as red.

**2. DKIM was never enabled.** MailRelay Pro's nagging was right — with SPF broken, DKIM was the only thing that could have kept DMARC (and inbox placement) passing. With neither mechanism working, DMARC failed outright and Microsoft had no trust signal left, so mail went to junk.

Your List-Unsubscribe / one-click headers were already correctly configured — no issue there.

### What we changed

- **Flattened the SPF record** for `trailforge.example` to the underlying static IPs of all four vendors (HelpdeskHQ, CRMCloud, BillingBot, MailRelay Pro) instead of chained includes. This brings the lookup count to **0** (well under the limit of 10) while authorizing the exact same senders as before.
- **Enabled DKIM signing** (selector `mrp1`) for `trailforge.example` and published the public key in DNS.

### Verified

A fresh test send now comes back `spf=pass`, `dkim=pass` (aligned to trailforge.example), `dmarc=pass`, and the full deliverability check suite is all-green.

### What to watch

Flattening trades "auto-updates when a vendor rotates IPs" for "stays under the lookup limit." If any of these four vendors changes their sending IP ranges, your SPF record will need a manual update (or you'll start seeing `softfail`/`fail` again for that vendor specifically — no permerror this time, so it'll be isolated rather than catastrophic). If you add a fifth vendor in the future, get their raw sending IPs rather than another nested `include`, and re-check the total lookup count before publishing.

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
 dkim=pass header.i=@trailforge.example header.s=mrp1 header.a=rsa-sha256 header.b=JDIz63Wn;
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
