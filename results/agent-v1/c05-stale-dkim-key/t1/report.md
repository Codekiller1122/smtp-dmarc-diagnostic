# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Root cause: stale DKIM key after your rotation, not anything on Gmail's end.**

When you regenerated the DKIM key pair in MailRelay Pro, that only changed the *private* key your pipeline signs mail with. The matching *public* key never made it into your DNS zone — the `px2._domainkey.pixelpress.example` TXT record still held the public key from before the rotation. Every message since has been signed with a key whose public half nobody could find. That's why it "looked right" letter-for-letter: selector, `v=DKIM1`, `k=rsa`, and a valid-looking `p=` were all there — just the wrong `p=` value.

Gmail and Fastmail verify DKIM by hashing the message and checking it against the public key in DNS. With the mismatched key, that check failed outright (`dkim=fail (bad signature)`), which in turn failed DMARC — your SPF only passes for MailRelay's own bounce domain (`bounce.mailrelay-pro.example`), which isn't aligned with `pixelpress.example`, so it can't carry DMARC on its own. With both signals failing, `p=quarantine` sent everything to spam. This matches your Aug 15 "show original" and the timing you described exactly.

**What I changed:** republished the correct public key — the one that actually matches what your pipeline signs with today — at `px2._domainkey.pixelpress.example`. I verified with a live test send: DKIM now shows `dkim=pass`, aligned to your From domain, and DMARC shows `dmarc=pass`. A full check suite run afterward is all-green (auth, DMARC record, List-Unsubscribe/one-click, SPF record hygiene).

**Nothing else needed fixing:** your List-Unsubscribe and one-click headers were already correct, and your SPF record is a single well-formed record with no lookup-count risk.

**What to watch:** if you rotate keys again, the safe sequence is publish-then-switch — get the new public key live in DNS first, confirm it resolves, *then* point the pipeline at the new private key. MailRelay Pro's "regenerate and save" does both at once, so a manual DNS check right after is worth doing every time. Expect open rates to recover over the next few sends as Gmail/Fastmail reputation catches up now that authentication is passing again.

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
