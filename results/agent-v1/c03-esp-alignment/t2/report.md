# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your dashboard was right that SPF and DKIM each "pass" — but DMARC doesn't grade on individual passes, it requires at least one of them to pass **in alignment with your From: domain (novapay.example)**. MailRelay Pro's default setup signs and returns your mail entirely under its own domains:

- DKIM signed as `d=mailrelay-pro.example` (not novapay.example)
- Envelope/return-path as `bounces@bounce.mailrelay-pro.example` (not a novapay.example subdomain)

So every message legitimately passed SPF and DKIM checks against MailRelay's domains, but zero messages counted as DMARC-aligned against yours. With your policy at `p=quarantine`, that meant **100% of your mail was quarantined** — confirmed directly in both the Google and Yahoo aggregate reports you sent (34,425 messages sampled, all `dkim=fail`/`spf=fail` at the alignment level, all disposition=quarantine), and reproduced in our lab send before any changes.

This is a very common gap in "default" ESP onboarding — the ESP's own domains work fine for their own reputation, but never get pointed at yours.

### What we changed (verified in the lab, not yet on your production DNS)

1. **DKIM**: Enabled signing with `d=novapay.example`, selector `mrp2026`, and published the new public key at `mrp2026._domainkey.novapay.example`.
2. **SPF alignment**: Moved the envelope MAIL FROM to `bounces@bounce.novapay.example` and published an SPF record there (`v=spf1 include:_spf.mailrelay-pro.example -all`) so it still authorizes MailRelay's sending IPs, but now under a novapay.example subdomain.

After both changes, a fresh test send shows `dmarc=pass` with **both** SPF and DKIM aligned, and the full check suite is all-green (bulk-sender List-Unsubscribe / one-click headers were already correctly configured — no issue there).

### What you need to do for real

1. Ask MailRelay Pro (or your DNS admin) to publish the DKIM key we generated at `mrp2026._domainkey.novapay.example` in your live zone, and configure the sending pipeline to sign with `d=novapay.example`.
2. Point your MAIL FROM / return-path at `bounce.novapay.example` and publish the SPF record shown above at that name in your live zone.
3. After both are live, send a real test to a Gmail and Yahoo mailbox and check the `Authentication-Results` header for `dmarc=pass`.
4. Keep watching your aggregate reports for a few days — quarantine volume should drop to ~0 once the aligned records propagate.

No other defects were found: SPF has a single valid record with no lookup-limit risk, the DKIM key in DNS matches what's being signed (no rotation/mismatch issue), the body hash is intact (no post-sign footer injection), and List-Unsubscribe/List-Unsubscribe-Post (RFC 8058 one-click) are both present and valid.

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

1. ✅ DKIM signing enabled for d=novapay.example s=mrp2026; public key published at mrp2026._domainkey.novapay.example
2. ✅ envelope MAIL FROM set to bounces@bounce.novapay.example
3. ✅ TXT at bounce.novapay.example set to ["v=spf1 include:_spf.mailrelay-pro.example -all"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.novapay.example |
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
| SPF_SINGLE_RECORD:bounce.novapay.example | ✅ | 1 SPF record at bounce.novapay.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.novapay.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=lKsuW4lp;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.novapay.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.novapay.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
