# Deliverability diagnosis — c12-agency-pileup

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What was broken

1. **SPF: too many DNS lookups (permerror)** -- Your SPF record at `velvetmode.example` included five services (MailRelay Pro plus four marketing tools from past agencies: adtrackly, popupgenie, surveysnap, chatnudge). Walking the chain, those includes resolve to 11 total DNS lookups once their own nested includes are counted -- one over the RFC limit of 10. Any receiver doing a strict SPF check gets a hard `permerror`, which DMARC treats as a full SPF failure. This alone was enough to sink deliverability at Gmail/Yahoo scale.

   **Fix applied:** rewrote the SPF record to authorize only the service you actually send through (confirmed against your pipeline's HELO/IP): `v=spf1 include:_spf.mailrelay-pro.example ~all`. SPF now passes and aligns. If you still use any of the other four tools for actual outbound mail (not just tracking pixels/popups), tell us and we'll add just that one include back -- but each addition should be re-checked against the 10-lookup budget.

2. **DKIM: stale public key from the July rotation (bad signature)** -- Your sending pipeline signs with selector `vm1`, but the public key published in DNS for `vm1._domainkey.velvetmode.example` was a different, older key -- left over from before the last agency's credential rotation. Every signature verified as `dkim=fail (bad signature)`.

   **Fix applied:** published the public key that matches what the pipeline currently signs with. DKIM now verifies and aligns.

3. **Missing List-Unsubscribe header (bulk-sender requirement)** -- Your campaign mail carried no `List-Unsubscribe` header at all. Gmail and Yahoo require this (plus one-click support) for bulk senders like you, independent of authentication -- this alone can trigger spam foldering or throttling.

   **Fix applied:** added `List-Unsubscribe` (mailto: + https:) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` to all outgoing mail.

### What was already fine
- Your DMARC record (`p=none`, `rua=` reporting) was correctly published -- keep it while you monitor the fix, then consider moving to `p=quarantine` once a few days of clean reports come in.
- Both aggregate reports show 100% of your failing volume coming from your own sending IP -- no evidence anyone is spoofing velvetmode.example, so no urgency to jump to `p=reject`.

### Verified
After applying all three fixes, `run_check_suite` shows all-green: SPF pass, DKIM pass, DMARC pass (aligned on both), and both List-Unsubscribe checks passing. A fresh `send_test_mail` confirmed the same on a live message.

### Before your launch
- If you re-add any of the disabled marketing-tool SPF includes, recheck the lookup count -- you have zero headroom back to the limit as configured.
- Rotate DKIM keys through the same "publish new key, verify pass, then cut over" sequence next time to avoid a repeat of the July gap.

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
