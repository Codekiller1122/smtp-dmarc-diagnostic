# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your MailRelay Pro setup was authenticating mail correctly, but on the *wrong identities* -- so DMARC failed even while SPF and DKIM individually showed green on MailRelay's dashboard. DMARC doesn't just require SPF/DKIM to pass; it requires at least one of them to pass **as a domain aligned with your From address** (novapay.example).

Two unaligned defaults were in place at once:

1. **SPF (DMARC_ALIGNMENT_SPF):** your envelope return-path was `bounces@bounce.mailrelay-pro.example` -- MailRelay's own bounce domain, not yours. SPF passed for that domain, but DMARC ignores an SPF pass that isn't aligned to novapay.example.
2. **DKIM (DMARC_ALIGNMENT_DKIM):** MailRelay was signing mail with `d=mailrelay-pro.example` (their own signing domain) instead of yours. The signature verified fine, but again on the wrong domain for DMARC alignment purposes.

With neither mechanism aligned, every message hit your `p=quarantine` policy -- exactly what your enterprise customers' Google Workspace admins saw.

### What we verified

- Reproduced the failure live: `send_test_mail` against your original config returned `spf=pass` (unaligned) + `dkim=pass` (unaligned) + `dmarc=fail`, matching the two aggregate reports you sent (Google: 26,310 msgs, Yahoo: 8,115 msgs, both `dkim=fail/spf=fail` at the DMARC policy layer despite per-mechanism passes).
- Confirmed via `run_check_suite` that this was the *only* problem -- DMARC record, DNS zone, and your bulk-sender headers (List-Unsubscribe with RFC 8058 one-click) were already correctly configured.

### What we changed

- Re-issued the DKIM key and switched signing to **d=novapay.example** (selector `mrp2026`), publishing the new public key at `mrp2026._domainkey.novapay.example`.
- Pointed the envelope return-path at a domain you own, **bounce.novapay.example**, and published an SPF record there (`include:_spf.mailrelay-pro.example`) authorizing MailRelay's sending IP.
- Re-sent a test message: **DMARC now passes with both SPF and DKIM aligned**, and the full check suite is all-green.

### What to watch next

- Confirm your DNS provider shows `mrp2026._domainkey.novapay.example` and `bounce.novapay.example` TXT records live (they're already live in this sandbox; production propagation may take up to your zone's TTL).
- Watch your next DMARC aggregate reports (24-48h) -- you should see `dkim=pass`/`spf=pass` at the policy_evaluated level, not just in auth_results.
- MailRelay's own dashboard will likely keep showing "SPF/DKIM: PASS" regardless -- that check was never wrong, it just wasn't the metric that mattered. Ask them to confirm they're now signing/relaying under your domain by default for new customers, since this looks like their default onboarding flow, not something unique to your account.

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
2. ✅ TXT at bounce.novapay.example set to ["v=spf1 include:_spf.mailrelay-pro.example -all"]
3. ✅ envelope MAIL FROM set to bounces@bounce.novapay.example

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
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=RT2oyj3M;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.novapay.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.novapay.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
