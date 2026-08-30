# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: stale DNS after your key rotation

Your instinct to rotate DKIM keys after the audit was correct — but "regenerate the pair and save" in MailRelay Pro only swapped the *private* key the pipeline signs with. It didn't push the new *public* key out to your DNS TXT record at `px2._domainkey.pixelpress.example`. From that moment, every message was signed with a key whose public half nobody could find — DNS still had the pre-rotation key.

That produces exactly the symptom you saw:
- **DKIM verdict:** `dkim=fail (bad signature)` — the selector and domain matched (so it *looked* fine on manual inspection), but the signature itself didn't verify against the published key.
- **DMARC verdict:** `dmarc=fail` — because your envelope/return-path (`bounces@bounce.mailrelay-pro.example`) is a different domain from `pixelpress.example`, it doesn't count as an aligned pass on its own. With DKIM broken, you had *zero* aligned authentication, so Gmail and Fastmail applied your `p=quarantine` policy to everything — hence spam, and the open-rate drop from 52% to 11%.
- Your own Google DMARC aggregate report from the day after rotation confirms this at scale: all 3,890 messages in that window show `dkim=fail` and `disposition=quarantine`.

This is not something Gmail changed — it's a one-time side effect of the rotation not fully propagating.

### What I fixed
Republished the public key that matches what your pipeline is currently signing with, at `px2._domainkey.pixelpress.example`.

**Verified:** a test send now comes back `dkim=pass`, `dmarc=pass`, and the full deliverability check suite is all-green (auth, DMARC alignment, and your bulk-sender headers).

### What I did *not* need to touch
- Your `List-Unsubscribe` / `List-Unsubscribe-Post` (RFC 8058 one-click) headers were already correctly configured — no bulk-sender gap there.
- Your SPF record is clean (single record, one include, no lookup-limit issues). The ESP's bounce-domain-as-return-path pattern is normal and fine now that DKIM alignment is restored — no change needed there either.

### What to watch
- Deliverability/open rates should recover over the next few days as Gmail/Fastmail re-earn reputation on your domain — the quarantine period during the outage may have dinged sender reputation slightly.
- **Next time you rotate DKIM keys in MailRelay Pro**, confirm the new public key actually landed in DNS (e.g. `dig txt px2._domainkey.pixelpress.example`) before considering the rotation complete — the panel "saving" the new key pair does not guarantee it published.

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
