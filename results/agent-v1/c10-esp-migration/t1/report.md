# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: SPF was never updated for Blastwave

You were right that nothing was *removed* from your DNS during the migration — that's exactly the problem. Your SPF record at `fernwave.example` still only lists the old MailRelay Pro include:

```
v=spf1 include:_spf.mailrelay-pro.example ~all
```

Blastwave sends your product email from `198.51.100.77` using return-path `updates@fernwave.example`, but that IP was never added to your SPF authorization. Every message failed SPF (`softfail`, and would be `fail` under a strict policy).

Blastwave's DKIM signing (`d=blastwave.example`, selector `bw1`) was working correctly the whole time — the key in DNS matches what they sign with. But because they sign as `blastwave.example` rather than your domain, that DKIM pass doesn't count toward DMARC alignment for `fernwave.example`. With SPF failing and DKIM unaligned, DMARC had nothing to pass on, so Outlook quarantined the mail (your junk folder reports) and Gmail couldn't verify the sender identity (the question-mark avatar).

**This is a classic "checklist verified, but SPF wasn't" migration gap** — Blastwave's dashboard "Verified"/"DKIM active" only confirmed their own DKIM setup, not that your SPF record authorizes their sending IPs.

### Fix applied (in the sandbox — pending your review)

Updated the SPF TXT record at `fernwave.example` to:

```
v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all
```

This keeps the MailRelay include (harmless if you still use it anywhere, and well under the 10-lookup SPF limit at 2 lookups) and adds Blastwave's.

**Verified:** a fresh test send now authenticates as `spf=pass (aligned)`, `dkim=pass (unaligned, as expected)`, and `dmarc=pass`. The full check suite is all-green: aligned-pass rule satisfied, DMARC record present, List-Unsubscribe and RFC 8058 one-click headers both already correctly in place (no action needed there).

### What to watch next

- Once you cut over fully to Blastwave and stop using MailRelay Pro, you can remove the `include:_spf.mailrelay-pro.example` term to keep the SPF record minimal.
- Consider asking Blastwave whether they support custom/branded DKIM signing under `fernwave.example` (e.g. via a CNAME they provide) — that would give you an aligned DKIM pass as a second, independent path to DMARC success, so a future SPF hiccup alone can't take down deliverability.
- Keep pulling weekly DMARC aggregate reports for a cycle to confirm `dmarc=pass` shows up at volume from both Google and Microsoft before declaring this fully closed.

**Defect codes:** `SPF_MISSING_INCLUDE`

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

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | fernwave.example |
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
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
