# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your read of the DNS diff was correct — nothing was *removed*. The problem is what Blastwave's "Verified / DKIM active" checklist didn't tell you to *add*:

1. **SPF never learned about Blastwave.** Your SPF record still only lists `include:_spf.mailrelay-pro.example`. Blastwave sends from `198.51.100.77`, which is authorized under `_spf.blastwave.example` (`v=spf1 ip4:198.51.100.77 -all`) — but that include was never added to your record, so SPF softfails for every Blastwave message.
2. **DKIM signed as the wrong domain.** Blastwave's "DKIM active" means it signs mail with **its own** domain — `d=blastwave.example`, selector `bw1` — not `d=fernwave.example`. The signature itself was cryptographically valid (`dkim=pass`), but DMARC requires the signing domain to align with your `From:` domain, and `blastwave.example` never will. That's why Google and Microsoft's aggregate reports both show `dkim=pass` for `blastwave.example` right alongside `policy_evaluated dkim=fail` and `disposition=quarantine` — the signature was good, just for the wrong identity.

With neither leg aligned, DMARC had nothing to pass, and your `p=quarantine` policy did exactly what it's supposed to do.

### What I changed (verified in the lab)
- **SPF**: added `include:_spf.blastwave.example` to the `fernwave.example` TXT record, alongside the existing MailRelay include (kept in place in case you're running both in parallel). Re-sent test mail: `spf=pass`.
- **DKIM**: switched Blastwave's signing configuration to sign as `d=fernwave.example` (selector `bw1`), and published the matching public key at `bw1._domainkey.fernwave.example`. Re-sent test mail: `dkim=pass, aligned=true`.
- Re-ran the full check suite: **all green** — `dmarc=pass`, an aligned mechanism present, DMARC record present, and your List-Unsubscribe headers (already RFC 8058 one-click compliant — no change needed there) all check out.

### What to watch next
- Confirm with Blastwave support that your account is now configured to sign outbound mail as `fernwave.example`/`bw1` by default (I applied this in the lab pipeline; make the same change in their production dashboard).
- If you plan to fully retire MailRelay Pro, remove its SPF include at that time — leaving it is harmless for now but is one more lookup against your 10-lookup SPF budget.
- Give it a few days, then check your next DMARC aggregate reports (Google/Microsoft) for `dkim=pass`/`spf=pass` with `header.d=fernwave.example` on the Blastwave IP, confirming the fix holds in production, not just the lab.

**Defect codes:** `SPF_MISSING_INCLUDE`, `DMARC_ALIGNMENT_DKIM`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | fernwave.example |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain fernwave.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

## Changes applied (in the sandbox)

1. ✅ TXT at fernwave.example set to ["v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all"]
2. ✅ DKIM signing enabled for d=fernwave.example s=bw1; public key published at bw1._domainkey.fernwave.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | fernwave.example |
| DKIM | `pass` | d=fernwave.example s=bw1 (aligned) |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for fernwave.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) client-ip=198.51.100.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=ciQnGkam;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
