# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: stale DKIM DNS record after your key rotation — not a Gmail policy change.**

When you regenerated the DKIM keypair in MailRelay Pro, the sending pipeline immediately started signing outgoing mail with the *new* private key, but the *old* public key was left published at `px2._domainkey.pixelpress.example`. Every message's signature stopped verifying (`dkim=fail (bad signature)`) the moment you saved the rotation — exactly the day your open rate collapsed.

Because your envelope sender (`bounces@bounce.mailrelay-pro.example`) is MailRelay's own bounce domain, it doesn't align with `pixelpress.example` for DMARC purposes — that's normal and fine for ESPs, *as long as* DKIM is passing and aligned, since DKIM alone then satisfies DMARC. With DKIM broken, you had **no aligned pass at all**, so your own `p=quarantine` policy routed every issue to spam. This is confirmed by Google's aggregate report from the day after rotation: 3,890 messages, `dkim=fail`, disposition `quarantine`.

**What I did:**
1. Compared the DNS-published public key against the key your pipeline currently signs with — confirmed they were different (mismatch, not a missing selector).
2. Published the pipeline's current public key to `px2._domainkey.pixelpress.example`.
3. Sent a fresh test message: `dkim=pass`, `dmarc=pass`, aligned.
4. Ran the full check suite: all green — SPF, DKIM, DMARC, and both Google/Yahoo bulk-sender requirements (List-Unsubscribe + one-click) all pass.

**Nothing else needed changing** — your List-Unsubscribe/one-click headers and SPF setup were already correct.

**Going forward:** whenever you rotate DKIM keys again, publish the new public key to DNS *before or in the same step as* pointing the pipeline at the new private key — a brief overlap (old key still published, pipeline still signing with it) is safe; the reverse order (new key signing, old key published) is what caused this outage. DNS propagation is usually the safe buffer, not a race.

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
