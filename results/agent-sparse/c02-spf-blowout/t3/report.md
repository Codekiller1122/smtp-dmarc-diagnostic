# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

**1. SPF record over the 10-lookup limit (this is your "PermError").**
Every vendor's setup guide had you add one `include:`, and each one seemed harmless — but three of your four vendors (HelpdeskHQ, CRMCloud, BillingBot) each fan out to 2-3 more DNS lookups behind the scenes. Add those up with MailRelay Pro's own include and your record required **11 lookups**, one over the RFC 7208 hard limit of 10. Once a resolver hits that limit it can't finish evaluating SPF at all — it doesn't fail the mail, it aborts with `permerror`, which is exactly the bounce text you saw and why the online checker flagged it.

I fixed this by replacing the `include:` chains with the actual sending IP addresses those vendors resolve to today (a technique called "flattening"), bringing your record to **zero required lookups** while still authorizing every vendor. One tradeoff: if a vendor changes their sending IPs later, you'll need to update the flattened list (they won't be able to just tell you "nothing to do on your end" anymore) — I'd recommend asking each vendor for their static IP ranges going forward, or re-flattening periodically.

**2. DKIM was never configured.**
Confirmed both from your pipeline config and by sending a live test message through the lab — it went out unsigned (`dkim=none`). MailRelay Pro's nagging was correct: with SPF broken, DKIM was your only other path to an aligned DMARC pass, and it wasn't there. I enabled DKIM signing for `trailforge.example` (selector `mailrelay`) and confirmed it now passes and aligns.

### What I verified
- Live DNS showed the actual lookup chain and counted 11 lookups feeding the permerror.
- A test send through your real pipeline reproduced `spf=permerror`, `dkim=none`, `dmarc=fail` — matching your ticket.
- Your DMARC aggregate report from Microsoft confirmed this was your own MailRelay Pro IP failing, not a spoofer — so no separate anti-spoofing action is needed.
- After the fixes, a fresh test send now returns `spf=pass`, `dkim=pass` (aligned), `dmarc=pass`. Full check suite is all green, including your List-Unsubscribe / one-click headers, which were already correctly configured.

### What to watch
- Your DMARC policy is still `p=none` (monitor-only). Now that SPF+DKIM are both passing, it's worth moving to `p=quarantine` after a couple of weeks of clean DMARC reports, to actually get protection from the policy rather than just visibility.
- If you add a new vendor or a vendor migrates infrastructure, get their static IPs rather than another `include:` — you're at zero headroom-by-design now (flattened), and a new nested include could reintroduce the same problem.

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
2. ✅ DKIM signing enabled for d=trailforge.example s=mailrelay; public key published at mailrelay._domainkey.trailforge.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | trailforge.example |
| DKIM | `pass` | d=trailforge.example s=mailrelay (aligned) |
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
 dkim=pass header.i=@trailforge.example header.s=mailrelay header.a=rsa-sha256 header.b=p+LsW2uH;
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
