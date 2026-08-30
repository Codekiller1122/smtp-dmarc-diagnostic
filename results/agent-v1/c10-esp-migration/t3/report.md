# Deliverability diagnosis — c10-esp-migration

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Diagnosis: SPF record never updated for Blastwave

**Root cause:** Your DNS diff was right that nothing was *removed* — but something needed to be *added* and wasn't. Blastwave's "Verified / DKIM active" dashboard status only confirms DKIM signing is configured on their end (selector `bw1`, and we confirmed the public key in DNS matches what they sign with). It says nothing about SPF, which lives entirely in *your* zone and has to be updated by you whenever you add a new sending source.

Your `fernwave.example` SPF record still only authorized MailRelay Pro's IP range:
```
v=spf1 include:_spf.mailrelay-pro.example ~all
```
Blastwave sends from `198.51.100.77`, which was never in that list. So every Blastwave message fails SPF for your domain (`smtp.mailfrom=updates@fernwave.example`).

Because your DKIM signature is Blastwave's own domain (`d=blastwave.example`), it doesn't align with your `From:` header domain (`fernwave.example`) for DMARC purposes. With SPF failing and DKIM unaligned, DMARC had no passing, aligned mechanism — so your `p=quarantine` policy correctly did its job and quarantined the mail at Outlook and Gmail. This matches both providers' aggregate reports exactly: source IP 198.51.100.77, `spf=softfail`, `dkim=pass` for an unaligned domain, disposition=quarantine. No other IPs or domains showed up in those reports, so there's no evidence of spoofing or a third party involved — this was self-inflicted by the migration.

**Fix applied:** Added Blastwave's include to your SPF record:
```
v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all
```
(Left the MailRelay Pro include in place in case you still have any legacy senders; remove it once you're fully migrated to keep the record lean and under the 10-lookup limit.)

**Verified:** Re-sent a test message through the lab pipeline — now `spf=pass` (aligned with fernwave.example), `dmarc=pass`. Full check suite is all-green: DMARC record present, an aligned mechanism passes, and your List-Unsubscribe / one-click unsubscribe headers were already correctly set up (no action needed there).

**Watch next:** Any time you add or swap an ESP, update SPF (and ideally get them signing DKIM with a subdomain/selector that aligns to your domain, e.g. via CNAME delegation) as part of the migration checklist, not just "domain verified" in their dashboard.

**Defect codes:** `SPF_MISSING_INCLUDE`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | fernwave.example |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `fail` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain fernwave.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

## Changes applied (in the sandbox)

1. ✅ TXT at fernwave.example set to ["v=spf1 include:_spf.mailrelay-pro.example include:_spf.blastwave.example ~all"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | fernwave.example |
| DKIM | `pass` | d=blastwave.example s=bw1 (not aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for fernwave.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsub@fernwave.example>, <https://fernwave.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:fernwave.example | ✅ | 1 SPF record at fernwave.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) client-ip=198.51.100.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@blastwave.example header.s=bw1 header.a=rsa-sha256 header.b="5Iv3V/PS";
 spf=pass (mx.recipient-corp.example: domain of updates@fernwave.example designates 198.51.100.77 as permitted sender) smtp.mailfrom=updates@fernwave.example
 smtp.helo=mta.blastwave.example;
 dmarc=pass (p=QUARANTINE) header.from=fernwave.example header.d=fernwave.example
```

</details>
