# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause
Your MailRelay Pro dashboard was telling the truth — SPF and DKIM genuinely passed — but DMARC requires more than a raw pass: the passing identity must also be *aligned* with your From-domain (novapay.example). MailRelay Pro's default onboarding used its own domain for both authentication legs:
- **Envelope sender (Return-Path):** bounces@bounce.mailrelay-pro.example — SPF passed, but as mailrelay-pro.example, not novapay.example.
- **DKIM signature:** d=mailrelay-pro.example — DKIM passed, but again as mailrelay-pro.example, not novapay.example.

Since neither authenticated identity matched your From domain, every message failed DMARC alignment even though both underlying checks were green. Your DMARC policy (p=quarantine) then did exactly what it's configured to do: quarantine the unaligned mail. We confirmed this directly from your Google and Yahoo aggregate reports (100% of the ~34,400 reported messages: dkim=fail/spf=fail at the policy-evaluation layer, disposition=quarantine) and reproduced it live by sending a test message through your pipeline — the Authentication-Results header showed exactly this "pass but unaligned" pattern before any changes.

### What we changed
1. **Envelope sender realigned:** MAIL FROM is now bounces@novapay.example. Your zone already publishes `v=spf1 include:_spf.mailrelay-pro.example ~all` at novapay.example (it was just never being used as the envelope domain), so SPF now passes *and* aligns.
2. **DKIM realigned:** MailRelay Pro is now signing as d=novapay.example (selector mrp2026), with a fresh keypair published at mrp2026._domainkey.novapay.example. It continues to also sign as mailrelay-pro.example, which is harmless.

### Verified
A fresh test send now authenticates as: `dmarc=pass (p=QUARANTINE) header.from=novapay.example`, with both SPF and DKIM reported aligned. The full check suite (auth alignment, DMARC record, bulk-sender List-Unsubscribe/one-click) is all green — your List-Unsubscribe and RFC 8058 one-click headers were already correctly configured and needed no change.

### What to watch next
Pull a DMARC aggregate report in ~3-5 days and confirm the `policy_evaluated` block shows dkim=pass/spf=pass with disposition=none for source IP 198.51.100.10. If MailRelay Pro's control panel lets you pin the "friendly/signing domain" to novapay.example going forward (rather than relying on us to override it per-send), do that so future onboarding steps or key rotations don't silently revert to their default bounce/signing domain.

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
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=DVcrsqQD;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=bounces@novapay.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
