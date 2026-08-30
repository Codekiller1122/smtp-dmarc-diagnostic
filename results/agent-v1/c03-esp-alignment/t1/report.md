# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your MailRelay Pro dashboard wasn't wrong, and neither was your SPF include check -- but "SPF: PASS" and "DKIM: PASS" on the ESP's side don't automatically mean **DMARC** passes. DMARC has a stricter requirement than plain SPF/DKIM: whichever check passes has to be *aligned*, meaning it has to authenticate a domain that matches (or is a subdomain of) the address your customers see in the From: line -- `novapay.example`.

Your mail was:
- **SPF-passing** for `bounce.mailrelay-pro.example` (MailRelay's own return-path/bounce domain) -- not `novapay.example`.
- **DKIM-passing** but signed as `d=mailrelay-pro.example` (MailRelay's own signing domain) -- also not `novapay.example`.

Neither check was aligned to your domain, so DMARC had nothing to pass on, and with your policy at `p=quarantine`, Google Workspace and Yahoo correctly quarantined the mail. This is a very common trap with default ESP setups: the ESP signs and returns mail under its *own* domain unless you configure it to sign under yours.

We confirmed this is exactly what happened, not an incident of someone spoofing your domain: both aggregate DMARC reports you attached (Google and Yahoo, ~34k messages combined) show only one source IP -- MailRelay's own sending IP -- failing alignment. There's no evidence of third-party abuse here.

### What we changed

We enabled a second DKIM signature on your outgoing mail, keyed to your own domain: `d=novapay.example`, selector `novapay1`, with the public key published at `novapay1._domainkey.novapay.example`. Test sends now show:

- DKIM passes and is **aligned** (`header.i=@novapay.example`)
- DMARC passes (`dmarc=pass`)

MailRelay's original bounce-domain SPF pass is left exactly as-is -- that's the normal, expected ESP pattern and is no longer a problem now that DKIM carries alignment.

### What we did not need to touch

- Your DMARC policy (`p=quarantine`) is appropriate and doesn't need loosening.
- List-Unsubscribe and one-click unsubscribe (RFC 8058) were already correctly present on your bulk mail -- no bulk-sender compliance gap.
- Your SPF record and its single `include:` are fine as published; no lookup-limit or syntax issues.

### What to watch next

- Pull a fresh DMARC aggregate report in ~24-48h and confirm `dkim` alignment now shows `pass` for the `novapay.example` records.
- If MailRelay Pro's dashboard has a "custom DKIM domain" or "domain signing" setting, ask them to reflect this same `novapay.example` / `novapay1` key pairing on their side so it's their production signing config, not just this lab fix -- otherwise a future key rotation on their end could silently drop back to their own domain.
- Keep the DNS TXT record at `novapay1._domainkey.novapay.example` in place; removing it will make DKIM fail outright (selector-missing), which would put you right back to DMARC failure.

**Defect codes:** `DMARC_ALIGNMENT_DKIM`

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

1. ✅ DKIM signing enabled for d=novapay.example s=novapay1; public key published at novapay1._domainkey.novapay.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=novapay.example s=novapay1 (aligned) |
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
 dkim=pass header.i=@novapay.example header.s=novapay1 header.a=rsa-sha256 header.b=mXTdANUR;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
