# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

## What was actually broken

Your instinct was right that there's DNS cruft from three agencies, and the July credential rotation left a landmine — but the good news is it's exactly two DNS issues plus one header, all now fixed and verified in the lab.

**1. SPF was over RFC's 10-lookup limit → automatic hard fail (`SPF_LOOKUP_LIMIT`)**
Your root SPF record chained through five `include:` vendors — MailRelay Pro (your real ESP), plus AdTrackly, PopupGenie, SurveySnap, and ChatNudge. Several of those have their own nested includes (AdTrackly alone burns 3 lookups across its regions). Added up, evaluating your SPF record required **11 DNS lookups**, one over the limit RFC 7208 allows. Once over the limit, SPF returns `permerror` for *every* message, no matter who sent it or whether the sending IP was actually authorized. This is why both your Google and Yahoo DMARC aggregate reports show `spf=permerror` for your own legitimate sending IP (198.51.100.10) — it's not spoofing, it's your own record breaking itself.
- **Fix applied:** rewrote the record to `v=spf1 include:_spf.mailrelay-pro.example ~all`, keeping only the vendor that actually sends your mail. If AdTrackly, PopupGenie, SurveySnap, or ChatNudge are still live services you use for anything that sends mail as @velvetmode.example, tell me and I'll add just that one back — each addition should be weighed against the 10-lookup budget, not added reflexively.
- **Verified:** live test send now returns `spf=pass`.

**2. DKIM key mismatch from the July rotation (`DKIM_KEY_MISMATCH`)**
When the outgoing agency "rotated credentials" during offboarding, MailRelay Pro generated a new DKIM private key but the new *public* key was never published to `vm1._domainkey.velvetmode.example`. Every message has been signed with a key that doesn't match what's in DNS, so every DKIM check failed with `bad signature` (not "missing selector" — the record was present, just stale). This is confirmed both by the direct key-vs-DNS diff and by the same aggregate reports showing `dkim=fail`.
- **Fix applied:** republished the public key that matches what your pipeline currently signs with.
- **Verified:** live test send now returns `dkim=pass`, aligned.

With both fixed, DMARC now has an aligned mechanism to pass on — `dmarc=pass` confirmed by test send. This is almost certainly the root cause of the Gmail/Yahoo spam-foldering and MailRelay Pro's amber warning.

**3. No List-Unsubscribe header on bulk mail (`LIST_UNSUB_MISSING`)**
Your captured campaign email had no `List-Unsubscribe` header at all. Since you're a bulk sender, both Gmail and Yahoo require this (and one-click support specifically).
- **Fix applied:** pipeline now adds `List-Unsubscribe` (mailto + https) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail.
- **Verified:** check suite confirms both the header and RFC 8058 one-click compliance.

## What I deliberately did *not* change
- **DMARC policy** stays `p=none` — your aggregate reports show only your own legitimate IP failing (a side effect of the two bugs above), no evidence of anyone spoofing velvetmode.example. Once you've watched a few days of clean `p=none` reports post-fix, moving to `p=quarantine` is the natural next step before your launch, but that's a policy decision for you, not a bug fix.
- I left `bounce.mailrelay-pro.example`'s SPF record alone — it's a separate return-path domain, not in your alignment path, and not implicated in any failure.

## Current status
Full check suite is all-green: SPF pass, DKIM pass, DMARC pass, List-Unsubscribe + one-click present. Re-run a live campaign test before the launch and reconfirm against your DMARC aggregate reports in ~2 days to make sure the fail rate has dropped to zero.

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
