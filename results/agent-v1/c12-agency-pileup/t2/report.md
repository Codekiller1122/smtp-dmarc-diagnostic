# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### VelvetMode Deliverability Diagnosis

### Bottom line
Nothing here needed new tools or a new ESP - it needed cleanup. Three defects were verified and fixed; the lab suite is now all-green (SPF pass, DKIM pass, DMARC pass, both bulk-sender header checks pass).

### What was actually broken

**1. SPF record exceeded the 10-lookup limit (root cause of the SPF failures)**
Your `velvetmode.example` SPF record still included five services from past agencies (adtrackly, popupgenie, surveysnap, chatnudge, plus your real ESP mailrelay-pro). Walking through the nested includes, evaluating that record took **11 DNS lookups** - one over the hard RFC 7208 limit - so every receiver's SPF check aborted with `permerror`, regardless of whether the sending IP was actually authorized. Your own DMARC aggregate reports from Google and Yahoo confirm this: 100% of your mail (27,514 messages across the two reports) came from your real sending IP (198.51.100.10, MailRelay Pro) yet showed `spf=permerror`.

*Fix applied:* Rewrote the record to authorize only your actual sending service:
`v=spf1 include:_spf.mailrelay-pro.example ~all`
Verified by test send: SPF now `pass`. If you still use adtrackly/popupgenie/surveysnap/chatnudge for anything **other than sending mail as velvetmode.example**, they don't need to be in this record at all - none of them were your mail path.

**2. DKIM key mismatch from the July credential rotation**
The public key published in DNS for selector `vm1` did not match the private key MailRelay Pro is actually signing with - a stale record left behind when the last agency rotated credentials off-boarding. Every message signed fine but verified as `dkim=fail (bad signature)`, again confirmed independently by both Google's and Yahoo's aggregate reports for the same legitimate IP.

*Fix applied:* Published the pipeline's current public key to `vm1._domainkey.velvetmode.example`. Verified by test send: DKIM now `pass`, aligned with your From domain.

**3. Missing List-Unsubscribe / one-click headers**
Your captured campaign email had no `List-Unsubscribe` header at all. Since you send bulk volume, Gmail and Yahoo require this (and specifically the RFC 8058 one-click variant) or they'll throttle/foldering your mail independent of authentication.

*Fix applied:* Added `List-Unsubscribe` (mailto + https) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to outgoing mail. Verified by check suite: both bulk-sender rules now pass.

### What was NOT broken
- DMARC record itself (`p=none`) is fine as a landing point once auth passes underneath it - and your aggregate reports show no third-party spoofing traffic, only your own legitimate IP failing due to defects 1 and 2. No evidence supports tightening policy right now; revisit once you've watched a couple weeks of clean aggregate reports, then consider moving to `p=quarantine`.
- Your envelope-from (`style@velvetmode.example`) is already the aligned domain - no bounce-domain alignment gap to fix.
- MailRelay Pro's own bounce domain SPF record (`bounce.mailrelay-pro.example`) was untouched - it wasn't in your mail path and wasn't broken.

### What to watch
- MailRelay Pro's dashboard warning should clear once it sees SPF/DKIM/DMARC passing on live traffic.
- Pull fresh Google/Yahoo aggregate reports in 48-72 hours and confirm `dkim=pass`/`spf=pass` at volume before your launch date.
- Before adding any future agency's tool to DNS, ask whether it actually sends mail as velvetmode.example - if not, it doesn't belong in the SPF record.

**Defect codes:** `SPF_LOOKUP_LIMIT`, `DKIM_KEY_MISMATCH`, `LIST_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | velvetmode.example |
| DKIM | `fail` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain velvetmode.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ❌ | bulk sender without a valid List-Unsubscribe header (mailto: or https:) |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

## Changes applied (in the sandbox)

1. ✅ TXT at velvetmode.example set to ["v=spf1 include:_spf.mailrelay-pro.example ~all"]
2. ✅ published the pipeline's current public key at vm1._domainkey.velvetmode.example
3. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | velvetmode.example |
| DKIM | `pass` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for velvetmode.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@velvetmode.example>, <https://velvetmode.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b="Mvv/lOTS";
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
