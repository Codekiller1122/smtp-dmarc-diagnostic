# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was wrong
Your DKIM signing was never actually broken on MailRelay's side, and the DNS record the agency added wasn't wrong either — but they didn't match. MailRelay's pipeline signs your mail using the selector `bb1` (with a numeral "1"), but the TXT record the agency published was named `bbl` (with a lowercase "L"). Same-looking name, different DNS entry — so every signature verification came back as `dkim=neutral (no key)`, because nothing was published where the signature actually pointed.

Normally a single missed authentication mechanism wouldn't sink you: DMARC just needs one aligned pass (SPF or DKIM). Your SPF does pass, but only for MailRelay's own bounce domain (`bounce.mailrelay-pro.example`), which isn't your domain and so doesn't count toward DMARC alignment. With DKIM also failing, DMARC had nothing to pass on, hit your `p=quarantine` policy, and Gmail routed the mail to spam.

### What I verified
- Sent a live test through your current pipeline: confirmed `dkim=neutral (no key)` with selector `bb1`, and separately confirmed via DNS lookup that `bb1._domainkey.bloom-botanicals.example` doesn't exist while `bbl._domainkey.bloom-botanicals.example` does.
- Confirmed DMARC was failing outright (`dmarc=fail`, `p=QUARANTINE`) with neither SPF nor DKIM aligned — this is what put you in spam.

### What I changed
- Published the correct public key (matching what MailRelay's pipeline actually signs with) at the `bb1` selector.
- Re-sent a test message: DKIM now shows `dkim=pass`, aligned with your domain, and DMARC now shows `dmarc=pass`.
- Ran the full deliverability check suite: everything is green — SPF, an aligned authentication pass, DMARC record present, and your List-Unsubscribe / one-click unsubscribe headers (already correctly set up) both check out.

### What to watch next
- You can leave the old `bbl` TXT record in place (harmless) or ask the agency to remove it to avoid future confusion — just don't let anyone "fix" `bb1` again by pointing it back at that key.
- Your DMARC report will now show DKIM passes going forward; SPF will keep showing as unaligned/fail for MailRelay's bounce domain, and that's expected and fine as long as DKIM keeps passing.
- No changes were needed to your SPF record, DMARC policy, or unsubscribe headers — those were already correctly configured.

**Defect codes:** `DKIM_SELECTOR_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `neutral` | d=bloom-botanicals.example s=bb1 (aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain bloom-botanicals.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@bloom-botanicals.example>, <https://bloom-botanicals.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:bloom-botanicals.example | ✅ | 1 SPF record at bloom-botanicals.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ published the pipeline's current public key at bb1._domainkey.bloom-botanicals.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=bloom-botanicals.example s=bb1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for bloom-botanicals.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@bloom-botanicals.example>, <https://bloom-botanicals.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:bloom-botanicals.example | ✅ | 1 SPF record at bloom-botanicals.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@bloom-botanicals.example header.s=bb1 header.a=rsa-sha256 header.b=fYTBDYzi;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=bloom-botanicals.example header.d=bloom-botanicals.example
```

</details>
