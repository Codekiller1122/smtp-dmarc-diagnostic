# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was actually broken

Three separate problems were stacked on top of each other -- all three had to be fixed together to stop the spam-foldering:

**1. SPF was broken by DNS clutter (agency leftovers).** Your SPF record listed five `include:` mechanisms -- one each for four marketing/tracking tools (some of which you've since cancelled) plus MailRelay Pro, your actual sending service. Evaluating all five together required more than the 10 DNS lookups SPF allows (RFC 7208), so every receiving server gave up with a `permerror`. That counts as an outright SPF failure, not a soft warning.
  *Fix applied:* rewrote the record to authorize only MailRelay Pro, the service that actually sends your mail: `v=spf1 include:_spf.mailrelay-pro.example ~all`. SPF now passes. If you still use any of the other four tools to send mail (not just track/pop-up/survey), tell us and we'll add just that one back in.

**2. DKIM was signing with a key DNS didn't recognize.** This is very likely the artifact of the July agency offboarding "credential rotation": your sending pipeline was signing mail with one private key, but DNS still published the *old* public key for selector `vm1`. Every signature therefore verified as invalid (`dkim=fail (bad signature)`) -- this is a stale-key mismatch, not tampering with the message body after signing (we confirmed that by fixing only the DNS key, with no change to how the footer/body is attached, and signatures immediately started passing).
  *Fix applied:* published the public key that matches what your pipeline is currently signing with. DKIM now passes.

**3. No unsubscribe header at all.** Your campaign mail is bulk mail (confirmed in your pipeline config), but it carried no `List-Unsubscribe` header whatsoever -- Gmail and Yahoo both require one, with one-click support (RFC 8058), for any bulk sender. This alone can trigger bulk-sender penalties/foldering independent of authentication.
  *Fix applied:* added `List-Unsubscribe` (mailto + https) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail.

### Why this matches what you saw
With both SPF and DKIM failing, DMARC had no aligned pass on any message, so Gmail/Yahoo saw unauthenticated bulk mail from a domain with no working signal -- textbook spam-folder treatment. MailRelay Pro's amber "authentication degraded" warning is consistent with the DKIM bad-signature and SPF permerror it was seeing on outbound mail.

### What we checked to rule out other causes
- Your two aggregate DMARC reports (Google, Yahoo) show the *only* source IP failing is your own legitimate sending IP -- there is no evidence anyone is spoofing velvetmode.example. Your DMARC policy (`p=none`) is fine to leave as-is for now; we are not recommending a policy change.
- Only one SPF record exists at your domain apex (no duplicate `v=spf1` records), and its syntax was valid apart from the lookup-count problem.
- DKIM selector `vm1` did have a key published (this was a wrong key, not a missing one), and the fix required only a DNS key swap -- confirming it wasn't a body-modification (footer-append) problem.

### Verified state now
`run_check_suite` reports all green: SPF pass, DKIM pass, DMARC pass (aligned), List-Unsubscribe present with one-click support.

### Recommendation before your launch
Once mail volume stabilizes on the new SPF/DKIM config, consider moving DMARC from `p=none` to `p=quarantine` with a low `pct` to start building real protection -- but that's a follow-on step, not a blocker for the launch.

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
