# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong

Your Blastwave migration broke DMARC alignment in two independent ways, and both had to be fixed for mail to authenticate:

1. **SPF never learned about Blastwave.** Your SPF record still only lists the old MailRelay Pro include — that's why the diff against your backup looked "unchanged," but unchanged is exactly the bug. Blastwave sends from `198.51.100.77`, which wasn't authorized anywhere, so SPF came back `softfail` on every message.

2. **DKIM passed, but as the wrong domain.** Blastwave's "DKIM active" dashboard status is accurate — the signature verifies — but it signs mail as `blastwave.example`, not `fernwave.example`. DMARC requires the DKIM (or SPF) domain to match your From header domain, and `blastwave.example` never will. That's a generic ESP default, not a broken key.

With both identifiers unaligned, DMARC failed on 100% of your traffic (confirmed in both your Google and Microsoft aggregate reports — 9,420 and 3,115 messages respectively, all `dmarc=fail`, all quarantined), which is exactly the Outlook-junking / Gmail question-mark-avatar behavior you reported.

### What I changed (in the lab; awaiting your approval to apply for real)

- **SPF**: added `include:_spf.blastwave.example` to your record (kept the MailRelay include in place, since removing it wasn't part of the reported problem):
  `v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all`
- **DKIM**: switched Blastwave's signing configuration to sign as `fernwave.example` (selector `bw1`) instead of `blastwave.example`, and published the new public key at `bw1._domainkey.fernwave.example`.

### Verified

Sent a test message through the pipeline after each change. Before: `spf=softfail`, `dkim` aligned=false, `dmarc=fail`. After both fixes: `spf=pass`, `dkim=pass` aligned=true for fernwave.example, `dmarc=pass`. Full check suite now reports all-green — auth alignment, DMARC record, and your List-Unsubscribe/one-click headers (those were already correct, no change needed there).

### What to watch

- In Blastwave's dashboard, look for a "custom DKIM domain" or "brand your DKIM" setting and confirm it's now pointed at `fernwave.example` — you want their control panel to agree with what's in DNS.
- Give it a few days and re-pull DMARC aggregate reports to confirm `dkim` and `spf` show `pass`/aligned at volume, not just in this one test send.
- If you ever fully decommission MailRelay Pro, remove its SPF include at that time — not urgent now, just a follow-up.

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
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=HGPQ7OvL;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
