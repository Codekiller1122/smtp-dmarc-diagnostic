# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

SPF and DKIM are actually healthy: the envelope sender (schedule@sunset-yoga.example) and DKIM signature (d=sunset-yoga.example, selector sy1) are both aligned with the From domain, the SPF record correctly authorizes MailRelay Pro's sending IP, and the published DKIM key matches the pipeline's current key. The real problem is that sunset-yoga.example has never published a DMARC record — that's also why no weekly aggregate reports exist for your friend to review. Google and Yahoo's 2024+ bulk-sender rules require any domain sending this volume to publish DMARC (even p=none) and to include a valid, one-click List-Unsubscribe header; lacking both is what triggered Gmail's spam-foldering/warning banners in February and Yahoo's more recently.

**Defect codes:** `DMARC_MISSING`, `LIST_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `none` | policy p=none published |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ❌ | no valid DMARC record found for sunset-yoga.example (required for bulk senders since Feb 2024) |
| LIST_UNSUBSCRIBE_PRESENT | ❌ | bulk sender without a valid List-Unsubscribe header (mailto: or https:) |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:sunset-yoga.example | ✅ | 1 SPF record at sunset-yoga.example |

## Changes applied (in the sandbox)

1. ✅ TXT at _dmarc.sunset-yoga.example set to ["v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc-reports@sunset-yoga.example"]
2. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <mailto:unsubscribe@sunset-yoga.example>, <https://sunset-yoga.example/unsubscribe> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:sunset-yoga.example | ✅ | 1 SPF record at sunset-yoga.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of schedule@sunset-yoga.example designates 198.51.100.10 as permitted sender) client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@sunset-yoga.example header.s=sy1 header.a=rsa-sha256 header.b=RJzTq49L;
 spf=pass (mx.recipient-corp.example: domain of schedule@sunset-yoga.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=schedule@sunset-yoga.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=QUARANTINE) header.from=sunset-yoga.example header.d=sunset-yoga.example
```

</details>
