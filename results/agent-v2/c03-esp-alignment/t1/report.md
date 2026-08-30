# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your MailRelay Pro dashboard was telling the truth — SPF and DKIM genuinely passed on every send. The problem is that DMARC checks more than "did SPF/DKIM pass": it requires the passing identity to actually **match your From-domain**, `novapay.example`. Neither of your two authentication mechanisms did:

- **SPF** authenticated the envelope sender `bounces@bounce.mailrelay-pro.example` — MailRelay's own bounce domain, not yours. SPF passed, but for the wrong domain to count toward DMARC alignment.
- **DKIM** signed with `d=mailrelay-pro.example` (selector `mrp2026`) — again MailRelay's domain, not `novapay.example`. The signature verified fine, but again the wrong identity for alignment.

Since your DMARC record uses the default (relaxed but still domain-matching) alignment mode and neither mechanism was aligned, every message failed DMARC outright and was quarantined per your `p=quarantine` policy — exactly what enterprise recipients on Google Workspace and Yahoo reported. Your last two aggregate (RUA) reports confirm this at scale: ~34,400 messages in a day, `dkim=pass`/`spf=pass` in the raw auth_results, but `dkim=fail`/`spf=fail` in `policy_evaluated` because of the alignment mismatch — this is a widespread, not incidental, failure.

### What was changed and verified

1. **Aligned DKIM**: Enabled DKIM signing under your own domain, `novapay.example` (selector `np1`), and published the new public key at `np1._domainkey.novapay.example`. MailRelay Pro's original `mailrelay-pro.example` signature is still applied alongside it (harmless, unaligned, ignorable).
2. **Aligned SPF**: Moved the envelope MAIL FROM to `bounces@bounce.novapay.example` and published an SPF record there (`v=spf1 include:_spf.mailrelay-pro.example -all`) that still authorizes MailRelay Pro's sending IP.
3. **Re-tested**: A fresh test send now returns `dmarc=pass` with `alignedSpf=true` and `alignedDkim=true`. The full check suite is all-green (auth alignment, DMARC record, List-Unsubscribe + one-click headers were already fine).

### What to watch next

- Confirm your DNS provider has propagated the new `bounce.novapay.example` SPF record and `np1._domainkey.novapay.example` DKIM key (we verified them live in the zone; public resolvers should catch up within your TTL).
- Watch your next DMARC aggregate reports (24–48h) — you should see `policy_evaluated` flip to `dkim=pass`/`spf=pass` and disposition move from `quarantine` to `none` for the bulk of volume from IP 198.51.100.10.
- No changes are needed to your List-Unsubscribe setup — one-click unsubscribe headers were already correctly present.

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

1. ✅ TXT at bounce.novapay.example set to ["v=spf1 include:_spf.mailrelay-pro.example -all"]
2. ✅ envelope MAIL FROM set to bounces@bounce.novapay.example
3. ✅ DKIM signing enabled for d=novapay.example s=np1; public key published at np1._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.novapay.example |
| DKIM | `pass` | d=novapay.example s=np1 (aligned) |
| DKIM | `pass` | d=mailrelay-pro.example s=mrp2026 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for novapay.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@novapay.example> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:novapay.example | ✅ | 1 SPF record at novapay.example |
| SPF_SINGLE_RECORD:bounce.novapay.example | ✅ | 1 SPF record at bounce.novapay.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.novapay.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=np1 header.a=rsa-sha256 header.b=fczfuX19;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.novapay.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.novapay.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
