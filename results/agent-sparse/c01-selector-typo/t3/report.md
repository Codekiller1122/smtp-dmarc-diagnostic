# Deliverability diagnosis — c01-selector-typo

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Root cause: the DKIM DNS record was never actually published

Your agency and MailRelay Pro were both half-right, which is why you got conflicting answers:

- **MailRelay Pro** is telling the truth: their pipeline *is* signing every outgoing message with a DKIM signature using selector `bb1`.
- **Your agency** is wrong that the record is live: I queried your DNS directly and `bb1._domainkey.bloom-botanicals.example` did not exist at all (`ENOTFOUND`). Whatever was added Friday, it isn't at the name Gmail actually checks.

The effect: Gmail sees a DKIM signature on your mail, goes to look up the public key to verify it, finds nothing, and reports `dkim=neutral (no key)`. Because your return-path also uses MailRelay's own bounce domain (normal for an ESP, and not a problem by itself), there was no other aligned identity to fall back on — so DMARC failed outright, and your published policy (`p=quarantine`) is exactly what's routing the campaigns to spam. Your own Aug 14 Gmail aggregate report confirms this has been happening on every send since the switch (1,174 messages, all `dkim=neutral`, all quarantined) — this isn't a one-off test artifact.

### What I changed
Published the correct public key at `bb1._domainkey.bloom-botanicals.example`, matching the private key MailRelay Pro is already signing with.

### Verified fix
Re-sent a test message and reran the full authentication suite:
- `dkim=pass` (was `neutral (no key)`)
- `dmarc=pass`, aligned via DKIM (was `fail`)
- SPF, DMARC record presence, List-Unsubscribe, and RFC 8058 one-click unsubscribe were all already fine and remain so.

All checks are now green. No other issues were found — your SPF record, DMARC policy, and unsubscribe headers were correctly configured before and after this fix.

### What to watch
- Ask your agency to double-check *where* they added the record next time (exact host/name, no typos, and that it actually saved) rather than trusting the onboarding checklist was followed.
- Keep an eye on Gmail's aggregate DMARC reports for the next few days — you should see `dkim=pass`/`dmarc=pass` at 100% for the `bloom-botanicals.example` records going forward.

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
