# Deliverability diagnosis — c02-spf-blowout

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Two separate problems were both hitting your order confirmations at once:

**1. SPF PermError from too many vendor includes (SPF_LOOKUP_LIMIT).** Every time you added a vendor's "add our include to your SPF record" line, you also inherited *their* nested includes. Counting through your DNS export: HelpdeskHQ's include expands into 2 more lookups, CRMCloud's into 3, BillingBot's into 2, plus the 4 top-level includes themselves — 11 DNS lookups total to evaluate one SPF check. RFC 7208 caps this at 10, so every receiving mail server (Microsoft included) hit a PermError and had to treat your mail as if SPF wasn't there at all. That's the "SPF PermError" bounce you saw, and it's also why the DMARC report from Microsoft shows `spf=permerror` on your own legitimate sending IP (198.51.100.10) — this is your real mail failing, not spoofed traffic.

**2. No DKIM signing at all (DKIM_MISSING).** MailRelay Pro wasn't nagging you for no reason — with SPF broken, DKIM was your only remaining path to a DMARC pass, and it wasn't configured. Confirmed directly: the pipeline sends unsigned mail (`dkim=none (message not signed)`).

With both authentication mechanisms down, DMARC failed on every message, which is why Microsoft was routing your confirmations to junk.

### What I changed

- **Flattened your SPF record.** Replaced the four vendor includes (and their 7 nested sub-includes) with the actual sending IPs resolved from each vendor's chain, published directly at `trailforge.example`: MailRelay Pro, HelpdeskHQ (both regions), CRMCloud (all three pools), and BillingBot (both pools). This is 0 DNS lookups instead of 11 — SPF now evaluates cleanly and passes.
- **Turned on DKIM signing** for `trailforge.example` with selector `mailrelay`, and published the public key at `mailrelay._domainkey.trailforge.example`. Every message now carries a valid, aligned DKIM signature.

### Verified

Sent a fresh test message through your pipeline and ran the full check suite after each change:
- SPF: `permerror` → `pass`
- DKIM: `none` → `pass` (aligned, `d=trailforge.example`)
- DMARC: `fail` → `pass`
- All bulk-sender checks (List-Unsubscribe + one-click) were already fine — no change needed there.
- `run_check_suite` now reports all green with zero failures.

### Watch next

- **SPF is now a flattened snapshot of vendor IPs**, not a live include chain. If MailRelay Pro, HelpdeskHQ, CRMCloud, or BillingBot rotate their sending IPs, your SPF record won't auto-update anymore — you'll need to refresh it (or re-add their include, budgeting your remaining lookup headroom carefully) when they announce an IP change.
- **Your DMARC policy is still `p=none`** (monitor-only) — appropriate while you confirm the fix holds, but consider moving to `p=quarantine` once a few days of aggregate reports confirm no legitimate stream is still failing.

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

1. ✅ TXT at trailforge.example set to ["v=spf1 ip4:198.51.100.10 ip4:192.0.2.10 ip4:192.0.2.11 ip4:192.0.2.20 ip4:192.0.2.30 ip4:192.0.2.31 ip4:192.0.2.32 ip4:192.0.2.40 ip4:192.0.2.41 ~all"]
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
 dkim=pass header.i=@trailforge.example header.s=mailrelay header.a=rsa-sha256 header.b=IJyxCDfk;
 spf=pass (mx.recipient-corp.example: domain of orders@trailforge.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=orders@trailforge.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=trailforge.example header.d=trailforge.example
```

</details>
