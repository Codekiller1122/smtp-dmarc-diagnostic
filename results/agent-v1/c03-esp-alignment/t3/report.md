# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: DMARC alignment, not authentication

Your dashboard wasn't lying — SPF and DKIM really were passing on every send. The problem is *whose* domain they were passing for.

- **SPF** was passing for `bounce.mailrelay-pro.example` (MailRelay's bounce/return-path domain), not `novapay.example`.
- **DKIM** was signing as `d=mailrelay-pro.example` (MailRelay's default shared selector `mrp2026`), not `novapay.example`.

DMARC doesn't just ask "did SPF or DKIM pass anywhere" — it requires the passing domain to *match* (align with) the domain in your `From:` header, `novapay.example`. Since neither mechanism was aligned, every message failed DMARC outright and was quarantined per your policy (`p=quarantine`), regardless of the green checkmarks on MailRelay's side. Your customers' "DMARC fail" screenshots and your own two most recent aggregate reports (Google, Yahoo) both confirm this exact pattern: `dkim=fail`/`spf=fail` at the DMARC layer for `header_from=novapay.example`, alongside underlying pass results for MailRelay's own domains.

### What we changed
We enabled DKIM signing under your own domain: mail is now also signed `d=novapay.example`, selector `np1`, with the public key published at `np1._domainkey.novapay.example`. This gives DMARC an aligned pass on every send, independent of MailRelay's shared signature.

### Verified
- Test send now shows `dkim=pass header.i=@novapay.example` (aligned) and `dmarc=pass (p=QUARANTINE)`.
- Full check suite is all-green: authentication, DMARC record, and your existing List-Unsubscribe / one-click unsubscribe headers all pass.

### What to watch next
- SPF still only passes for MailRelay's bounce domain (unaligned) — that's fine and normal now that DKIM carries alignment, but if you ever disable custom DKIM signing, DMARC will fail again. If you want SPF alignment too as a second leg, ask MailRelay to support sending via a `bounce.novapay.example` custom return-path (CNAME to their infrastructure) authorized in your SPF record.
- Watch your next DMARC aggregate reports (2-3 days) to confirm `novapay.example` now shows `dkim=pass` in the `policy_evaluated` block for MailRelay's sending IP, not just in `auth_results`.
- Keep the `mrp2026` selector's DNS record in place — MailRelay's pipeline still double-signs with it, which is harmless but no longer load-bearing.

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

1. ✅ DKIM signing enabled for d=novapay.example s=np1; public key published at np1._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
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
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=np1 header.a=rsa-sha256 header.b=nxv9rFqM;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
