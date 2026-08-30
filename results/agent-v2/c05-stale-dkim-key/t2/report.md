# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: stale DKIM key after rotation

Your read of the timeline was right — this started the day you rotated keys — but Gmail didn't change anything. When you regenerated the DKIM keypair in MailRelay Pro, the sending side started signing with the **new private key**, but the **new public key was never republished** to your DNS at `px2._domainkey.pixelpress.example`. The old public key stayed live.

That means every outgoing message was signed with a key that no longer matched what's in DNS. Result: `dkim=fail (bad signature)` on every message. Since DKIM was your only DMARC-aligned identity (your envelope sender, `bounces@bounce.mailrelay-pro.example`, is MailRelay's own bounce domain and was never going to align with `pixelpress.example` for DMARC purposes — that's normal and fine as long as DKIM passes), losing DKIM meant DMARC failed outright, and your `p=quarantine` policy sent everything to spam/junk at Gmail and Fastmail. This is exactly why it "LOOKED right" on your side — selector, TXT record, `v=DKIM1`, `k=rsa`, valid-looking `p=` blob were all present, just holding the *previous* key.

I confirmed this by comparing the public key published in DNS against the key your pipeline is actually signing with — they were two different keys under the same `px2` selector — and by sending a live test message through your pipeline, which came back `dkim=fail (bad signature)`, `aligned=true`, `dmarc=fail`.

### What I checked and ruled out
- **SPF**: valid, single record, correctly authorizes your sending IP. Not the problem.
- **DMARC record**: present, `p=quarantine`, correctly configured. Not weak/missing.
- **Spoofing**: the one aggregate report available shows only your own MailRelay Pro IP sending as your domain — no evidence of anyone else spoofing pixelpress.example.
- **List-Unsubscribe / one-click unsubscribe**: both present and RFC 8058-compliant. Not a bulk-sender compliance issue.
- **DKIM body integrity**: not modified after signing (the raw message hash matched what was signed once the key matched).

### What I fixed
Republished the correct public key — the one matching what MailRelay Pro is actually signing with — to `px2._domainkey.pixelpress.example`.

**Verification:** re-sent a test message through your pipeline. `dkim=pass`, `dmarc=pass (p=QUARANTINE)`, and the full check suite is now all-green (authentication, DMARC, and bulk-sender header rules all pass).

### What to watch next
- Next time you rotate DKIM keys in MailRelay Pro, the two steps — "generate new keypair" and "publish new public key to DNS" — must land together. If your provider offers auto-publish via CNAME to a MailRelay-hosted key record instead of a raw TXT, that removes this failure mode entirely for future rotations.
- Give it 24–48 hours and pull a fresh DMARC aggregate report to confirm `dkim=pass`/`dmarc=pass` at volume across Gmail and Fastmail before declaring it fully resolved — the check above is a single test message, not your full subscriber base.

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
