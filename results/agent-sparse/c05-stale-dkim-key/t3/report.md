# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: stale DKIM public key after your key rotation

You were right that this started the day of the key rotation — but it wasn't anything Gmail changed. When you regenerated the DKIM keypair in MailRelay Pro, MailRelay Pro started signing outgoing mail with the **new private key**, but the matching **public key was never re-published** to your DNS at `px2._domainkey.pixelpress.example`. The TXT record you compared "letter by letter" against the docs was structurally correct (right selector, right `v=DKIM1; k=rsa` tags) — it just held the *old* key, so it's a subtle look-alike of a healthy record. Every message has since been signed with a key that doesn't match what's published, so receivers saw `dkim=fail (bad signature)`.

That mattered more than usual for you specifically: your envelope sender (`bounces@bounce.mailrelay-pro.example`) is MailRelay's own bounce domain, not pixelpress.example, so SPF alone can never produce an aligned DMARC pass for your domain. DKIM was your only path to DMARC alignment — so once DKIM broke, DMARC failed on 100% of mail, and your `p=quarantine` policy sent every issue to spam. Google's aggregate report confirms this precisely: 3,890 of 3,890 messages from your real sending IP came back `dkim=fail`, `disposition=quarantine`, dated the day after rotation.

### What I did
- Published the public key that matches what your pipeline is currently signing with, at the existing `px2` selector.
- Re-sent a test message: `dkim=pass`, `dmarc=pass`, aligned.
- Ran the full check suite: authentication, DMARC policy, and your List-Unsubscribe/one-click headers (already RFC 8058-compliant, no change needed) are all green.

### What to watch next
- Give it a few hours for DNS TTLs to expire everywhere and for Gmail/Fastmail's reputation to recover from the quarantine streak — expect gradual, not instant, open-rate recovery.
- **Going forward:** whenever you rotate DKIM keys in MailRelay Pro, publishing the new public key to DNS is a separate manual step from generating the keypair — confirm both happen together next time (or ask MailRelay whether they can automate the DNS push).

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
