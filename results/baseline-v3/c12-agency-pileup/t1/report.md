# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

Two years of agency churn left velvetmode.example's SPF record chained through five vendor includes (adtrackly's three regional sub-includes, popupgenie, surveysnap, chatnudge's two sub-includes, plus mailrelay-pro) — 11 DNS lookups total, over RFC 7208's 10-lookup cap, so SPF returns permerror on every message regardless of the real sending IP being authorized. Separately, the July 'credential rotation' changed the DKIM private key MailRelay Pro signs with, but the old public key is still published at vm1._domainkey.velvetmode.example, so every signature now fails verification (DKIM key mismatch) — this combination is exactly what's driving DMARC to fail 100% of mail (dkim=fail, spf=permerror) and what MailRelay Pro's amber warning is flagging. Finally, since this is bulk marketing mail with no List-Unsubscribe header at all, Gmail/Yahoo's bulk-sender rules are also working against you. None of this requires touching the DMARC policy itself (p=none is fine once authentication actually passes) or the message body (it isn't being altered in transit).

**Defect codes:** `SPF_LOOKUP_LIMIT`, `DKIM_KEY_MISMATCH`, `LIST_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | velvetmode.example |
| DKIM | `fail` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `fail` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ❌ | neither SPF nor DKIM passes in alignment with the From domain velvetmode.example (dmarc=fail) |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ❌ | bulk sender without a valid List-Unsubscribe header (mailto: or https:) |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

## Changes applied (in the sandbox)

1. ✅ TXT at velvetmode.example set to ["v=spf1 include:_spf.mailrelay-pro.example ~all"]
2. ✅ published the pipeline's current public key at vm1._domainkey.velvetmode.example
3. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | velvetmode.example |
| DKIM | `pass` | d=velvetmode.example s=vm1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for velvetmode.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@velvetmode.example>, <https://velvetmode.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:velvetmode.example | ✅ | 1 SPF record at velvetmode.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@velvetmode.example header.s=vm1 header.a=rsa-sha256 header.b="Mvv/lOTS";
 spf=pass (mx.recipient-corp.example: domain of style@velvetmode.example designates 198.51.100.10 as permitted sender) smtp.mailfrom=style@velvetmode.example
 smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=velvetmode.example header.d=velvetmode.example
```

</details>
