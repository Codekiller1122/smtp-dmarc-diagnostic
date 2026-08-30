# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: neither auth mechanism was aligned with your From domain

Your MailRelay Pro dashboard showing "SPF: PASS, DKIM: PASS" was technically correct and still misleading — those checks were passing for **MailRelay's own domains**, not yours, and DMARC ignores an unaligned pass:

- **SPF** was evaluated against `smtp.mailfrom=bounces@bounce.mailrelay-pro.example` (MailRelay's bounce domain), not `novapay.example`.
- **DKIM** was signed `d=mailrelay-pro.example` (MailRelay's own signing domain), not `novapay.example`.

DMARC requires *at least one* of SPF or DKIM to pass **and** be aligned to the visible From domain (`novapay.example`). Here, both passed but neither was aligned, so every message failed DMARC and was quarantined by your enterprise recipients under your `p=quarantine` policy — exactly matching the pattern in both DMARC aggregate reports you sent (34,425 messages across Google and Yahoo, all `dkim=pass`/`spf=pass` individually but `dmarc=fail`, disposition=quarantine).

This is a known gap in MailRelay's *default* onboarding: it authenticates as itself unless you explicitly configure custom-domain SPF/DKIM.

### What I changed and verified

1. **Envelope sender (return-path):** switched from `bounces@bounce.mailrelay-pro.example` to `bounces@novapay.example`. Your zone already had `novapay.example` SPF authorizing MailRelay's servers (`v=spf1 include:_spf.mailrelay-pro.example ~all`) — it just wasn't the domain being used on the envelope. SPF now passes *and* aligns.
2. **DKIM signing:** switched signing identity from `d=mailrelay-pro.example` to `d=novapay.example` (selector `mrp2026`), with a fresh keypair published at `mrp2026._domainkey.novapay.example`. DKIM now passes *and* aligns.
3. Re-ran a full test send: `dmarc=pass (p=QUARANTINE) header.from=novapay.example`, and the full check suite is now all-green (auth, DMARC record, List-Unsubscribe, one-click unsubscribe all pass).

Note: MailRelay's own SPF/DKIM identities (`bounce.mailrelay-pro.example` / `mailrelay-pro.example`) will still show up in headers as a secondary, unaligned pass — that's expected and harmless now that an aligned mechanism also passes.

### Not broken, no action needed
Your `List-Unsubscribe` + `List-Unsubscribe-Post` (RFC 8058 one-click) headers were already correctly present — Google/Yahoo's bulk-sender requirement here was already satisfied.

### What to watch next
Pull a fresh DMARC aggregate report in 24–48 hours and confirm `dkim=pass`/`spf=pass` now show `domain=novapay.example` with `dmarc pass` in the `policy_evaluated` block, and that quarantine counts drop to ~0 for source IP 198.51.100.10.

**Defect codes:** `DMARC_ALIGNMENT_SPF`, `DMARC_ALIGNMENT_DKIM`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=mailrelay-pro.example s=mrp2026 (not aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain novapay.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@novapay.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:novapay.example | ✅ | 1 SPF record at novapay.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ envelope MAIL FROM set to bounces@novapay.example
2. ✅ DKIM signing enabled for d=novapay.example s=mrp2026; public key published at mrp2026._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | novapay.example |
| DKIM | `pass` | d=novapay.example s=mrp2026 (aligned) |
| DKIM | `pass` | d=mailrelay-pro.example s=mrp2026 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for novapay.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@novapay.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:novapay.example | ✅ | 1 SPF record at novapay.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=k8jjds1K;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=bounces@novapay.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
