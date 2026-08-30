# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: stale DKIM key in DNS after your rotation

You did the rotation correctly in MailRelay Pro — the pipeline started signing
outgoing mail with your new private key immediately. The miss was on the DNS
side: the **old public key was still published** at
`px2._domainkey.pixelpress.example`. Every message signed with the new key
could no longer be verified against the old key in DNS, so DKIM failed with
`dkim=fail (bad signature)` on every single send from that day forward.

Your DMARC record only has one aligned way to pass: DKIM on `pixelpress.example`.
Your SPF "pass" comes from MailRelay's own bounce domain
(`bounce.mailrelay-pro.example`), which is not aligned with `pixelpress.example`
under DMARC's rules — that's normal and by design for how MailRelay routes
bounces, not a defect on its own. But with DKIM broken, DMARC had *no* aligned
mechanism left to pass on, so it fell through to your `p=quarantine` policy —
which is exactly why Gmail and Fastmail routed everything to spam. The Google
aggregate report from the day after rotation confirms this precisely: 3,890
messages, `dkim=fail`, `spf=pass` (but on the unaligned bounce domain),
disposition `quarantine`.

### What I changed
- Published the pipeline's **current** public key at
  `px2._domainkey.pixelpress.example`, replacing the stale one.

### Verified
- Test send now returns `dkim=pass` (aligned) and `dmarc=pass`.
- Full check suite is all-green: authentication, DMARC alignment, and your
  bulk-sender requirements (List-Unsubscribe + one-click, already correctly
  configured) all pass.

### What to watch
- Nothing else needs to change. Your SPF, DMARC policy, and unsubscribe
  headers were already healthy — this was a single-cause incident.
- After the next MailRelay rotation, confirm the DNS TXT record is updated
  in the same change/runbook step as the key rotation itself, so this can't
  recur silently.
- Expect open rates to recover over the next few days as Gmail/Fastmail
  reputation catches up now that authentication is passing again.

**Defect codes:** `DKIM_KEY_MISMATCH`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `fail` | d=pixelpress.example s=px2 (aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain pixelpress.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@pixelpress.example>, <https://pixelpress.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:pixelpress.example | ✅ | 1 SPF record at pixelpress.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

## Changes applied (in the sandbox)

1. ✅ published the pipeline's current public key at px2._domainkey.pixelpress.example

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | bounce.mailrelay-pro.example |
| DKIM | `pass` | d=pixelpress.example s=px2 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for pixelpress.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@pixelpress.example>, <https://pixelpress.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:pixelpress.example | ✅ | 1 SPF record at pixelpress.example |
| SPF_SINGLE_RECORD:bounce.mailrelay-pro.example | ✅ | 1 SPF record at bounce.mailrelay-pro.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@pixelpress.example header.s=px2 header.a=rsa-sha256 header.b=GJlDXddc;
 spf=pass (mx.recipient-corp.example: domain of bounces@bounce.mailrelay-pro.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=bounces@bounce.mailrelay-pro.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=pixelpress.example header.d=pixelpress.example
```

</details>
