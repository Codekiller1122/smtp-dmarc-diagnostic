# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause

Your migration to Blastwave was incomplete in two DNS-facing ways that only show up under DMARC enforcement — this is why Blastwave's own "Verified / DKIM active" dashboard looked fine (it only checks that *a* signature validates, not that it's *aligned*).

**1. SPF never learned about Blastwave.** Your zone's SPF record (`v=spf1 include:_spf.mailrelay-pro.example ~all`) still only authorizes MailRelay Pro's sending IPs. Blastwave sends from `198.51.100.77`, which isn't covered, so every message soft-fails SPF. Confirmed via a live test send: `spf=softfail ... does not designate 198.51.100.77 as permitted sender`.

**2. DKIM was passing but not aligned.** Blastwave signs mail as `d=blastwave.example` (their own domain), not `d=fernwave.example`. DMARC requires the signing domain to match (or be a subdomain of) your From domain — `blastwave.example` never will. Both your Google and Microsoft aggregate reports show this exactly: DKIM signature `pass` but `policy_evaluated dkim=fail` because of the domain mismatch, so overall DMARC failed and Outlook/Gmail applied your `p=quarantine` policy to the mail.

### What we changed (verified in the lab)

- Added `include:_spf.blastwave.example` to the `fernwave.example` SPF record (kept the MailRelay include in case you still send other mail through it — remove it once you've confirmed you don't).
- Switched Blastwave's DKIM signing to `d=fernwave.example`, selector `bw1`, and published the matching public key at `bw1._domainkey.fernwave.example`.

A follow-up test send now shows `spf=pass`, `dkim=pass header.i=@fernwave.example (aligned)`, and `dmarc=pass`. The full check suite is all-green.

### What to watch next

- In Blastwave's dashboard, confirm the sending domain for DKIM is set to `fernwave.example` (not their shared domain) so this survives any config resync on their end.
- Once you've verified no other mail stream still relies on MailRelay Pro, drop the `include:_spf.mailrelay-pro.example` term to keep your SPF record lean.
- Your List-Unsubscribe / one-click headers were already correctly configured — no action needed there.
- Give it 24–48h and pull fresh Google/Microsoft aggregate reports to confirm `dkim`/`spf` show pass-and-aligned at volume, not just in this test.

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
 dkim=pass header.i=@fernwave.example header.s=bw1 header.a=rsa-sha256 header.b=oEoe65FB;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
