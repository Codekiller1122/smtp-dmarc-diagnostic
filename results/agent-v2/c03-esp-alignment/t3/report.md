# Deliverability diagnosis — c03-esp-alignment

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your MailRelay Pro dashboard wasn't lying — SPF and DKIM really were passing on every send. The problem is that DMARC doesn't just check "did SPF pass" and "did DKIM pass"; it checks whether the domain that passed SPF or DKIM *matches your From: address domain* (novapay.example). Neither did:

- **SPF** was authenticating `bounces@bounce.mailrelay-pro.example` — MailRelay Pro's own shared bounce domain, not yours.
- **DKIM** was signing as `d=mailrelay-pro.example` — again, MailRelay Pro's domain, not yours.

So every message showed "SPF: PASS, DKIM: PASS" in their dashboard, but DMARC evaluated `header.from=novapay.example` against two identities that both belonged to the ESP, found no match, and quarantined the mail at DMARC-enforcing receivers like Google Workspace. This is a well-known trap with ESP "default" setups: they authenticate as themselves unless you explicitly configure custom-domain signing and a custom return-path.

Interesting detail: your own DNS already had `novapay.example TXT "v=spf1 include:_spf.mailrelay-pro.example ~all"` — an aligned SPF record was sitting there unused because the pipeline's envelope sender never pointed at novapay.example. That's what your checker was seeing when it said "the include is in place" — it was checking the right record, just not the one actually being used on the wire.

### What I verified

1. Sent a test message through your exact pipeline config and read back the receiving MTA's `Authentication-Results`: `spf=pass` (domain=bounce.mailrelay-pro.example), `dkim=pass` (i=@mailrelay-pro.example), but `dmarc=fail`, `alignedSpf=false`, `alignedDkim=false`. This reproduces your customers' screenshots exactly.
2. Confirmed the DKIM signature itself was clean (matching selector/key, intact body hash, no rewriting) — the ESP's technical setup was fine, only the domain identity used for signing/bounce was wrong.
3. Confirmed no other issues: SPF has a single well-formed record with only 1 DNS lookup, DMARC record is present with `p=quarantine`, and List-Unsubscribe + one-click headers were already compliant for bulk-sender rules.

### What I changed

- Repointed the envelope return-path (MAIL FROM) to `bounces@novapay.example`, which is authorized by your existing SPF include — this now gives an aligned SPF pass.
- Enabled DKIM signing as `d=novapay.example` (selector `mrp2026`) and published the matching public key — this now gives an aligned DKIM pass.

Re-ran the test send and full check suite after the change: `dmarc=pass`, `alignedSpf=true`, `alignedDkim=true`, and the suite reports all-green with no remaining failures.

### What to watch next

- Confirm with MailRelay Pro that "custom bounce domain" and "custom DKIM domain" are the ones actually wired to your account going forward (not just staged in this sandbox), since their default onboarding evidently leaves both on the ESP's own domain.
- Keep collecting DMARC aggregate reports for the next few days to confirm 100% aligned-pass in production traffic before considering a policy move toward `p=reject`.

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
 dkim=pass header.i=@novapay.example header.s=mrp2026 header.a=rsa-sha256 header.b=LNlAGWc6;
 dkim=pass header.i=@mailrelay-pro.example header.s=mrp2026 header.a=rsa-sha256 header.b=Iq0mlHXO;
 spf=pass (mx.recipient-corp.example: domain of bounces@novapay.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=bounces@novapay.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=novapay.example header.d=novapay.example
```

</details>
