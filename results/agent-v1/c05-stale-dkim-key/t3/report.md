# Deliverability diagnosis — c05-stale-dkim-key

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: stale DKIM key in DNS after your rotation

You were right that something changed the day you rotated keys in MailRelay Pro — but it wasn't Gmail. When you regenerated the DKIM keypair, MailRelay started **signing** with the new private key immediately, but the matching **public key was never pushed to your DNS** at `px2._domainkey.pixelpress.example`. Your zone was still publishing the *old* public key from before the rotation.

Every outgoing message was signed with a key that no longer matched what was in DNS, so every recipient's DKIM check came back `dkim=fail (bad signature)`. Because DKIM is the only aligned authentication method for `pixelpress.example` (your SPF pass only covers MailRelay's bounce domain, `bounce.mailrelay-pro.example`, which is a normal ESP setup but doesn't count toward DMARC alignment on its own), DMARC failed on every message too — and with your policy at `p=quarantine`, that's exactly what sent two weeks of issues to spam.

This also explains why it "looked right" on manual inspection: the selector, record shape, and `v=DKIM1; k=rsa` syntax were all correct — the only thing wrong was the actual key bytes, which isn't something you can spot by eye.

**What I verified:**
- Sent a live test message through your current pipeline: got back `dkim=fail (bad signature)` and `dmarc=fail`, confirming the failure in real time (not just old evidence).
- Compared the DNS-published key against the key your pipeline currently signs with — confirmed they were two different keys.
- Checked your Google DMARC aggregate report from the week after rotation: 3,890 out of 3,890 messages from your own sending IP failed DKIM the same way, with no signs of a third party spoofing your domain — this was self-inflicted, not an attack or a Gmail policy change.

**What I changed:**
- Republished the public key that matches what your pipeline is actually signing with, to `px2._domainkey.pixelpress.example`.

**Confirmed fixed:** a fresh test send now comes back `dkim=pass` (aligned) and `dmarc=pass`. Full check suite is all-green, including SPF and your List-Unsubscribe / one-click headers, which were already correctly configured.

**What to watch:** give it 24–48 hours for DMARC aggregate reports to reflect the fix, and check your Gmail Postmaster Tools domain reputation over the next week or two — reputation damaged by two weeks of spam placement typically recovers gradually rather than instantly. If you rotate keys again, the last step is always to publish the new public key in DNS before (or immediately alongside) switching the pipeline to sign with it.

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
