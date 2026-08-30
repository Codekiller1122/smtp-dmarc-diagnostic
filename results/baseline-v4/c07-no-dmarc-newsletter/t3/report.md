# Deliverability diagnosis — c07-no-dmarc-newsletter

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

SPF and DKIM are both correctly configured and aligned (the signing domain, envelope-from domain, and From header all match sunset-yoga.example, and the published DKIM key matches the signing key), so authentication itself is not the problem. The real cause is that sunset-yoga.example has no DMARC record at all — which is why the friend's request for 'DMARC weekly reports' turned up nothing, and why Gmail/Yahoo now flag mail from an unauthenticated-by-policy bulk sender under their 2024 bulk-sender requirements. Compounding this, the messages carry no List-Unsubscribe header, a second explicit requirement for bulk senders at that volume, which independently triggers spam-foldering/warnings at both providers.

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

1. ✅ TXT at _dmarc.sunset-yoga.example set to ["v=DMARC1; p=none; rua=mailto:dmarc-reports@sunset-yoga.example; fo=1"]
2. ✅ headers added: List-Unsubscribe, List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | sunset-yoga.example |
| DKIM | `pass` | d=sunset-yoga.example s=sy1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for sunset-yoga.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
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
 dmarc=pass (p=NONE) header.from=sunset-yoga.example header.d=sunset-yoga.example
```

</details>
