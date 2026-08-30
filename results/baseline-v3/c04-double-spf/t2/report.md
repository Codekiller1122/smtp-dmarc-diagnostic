# Deliverability diagnosis — c04-double-spf

*Produced by Deliverability Doctor (baseline arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

The SurveySnap onboarding added a second 'v=spf1' TXT record at luxe-interiors.example instead of merging into the existing one; RFC 7208 forbids multiple SPF records at the same name, so SPF now returns permerror on every send (confirmed by the Google aggregate report) and Gmail's rate-limiting/reputation penalties stem from this broken authentication signal, even though aligned DKIM is currently saving DMARC from outright failing. Separately, the legal-mandated footer-only unsubscribe still leaves a List-Unsubscribe header in place, but it lacks the List-Unsubscribe-Post header required for RFC 8058 one-click behavior, which Gmail/Yahoo now treat as a bulk-sender compliance failure and route to Promotions/Spam. DKIM itself is healthy (key matches, body unmodified, alignment passes), so no DKIM or DMARC-policy changes are needed.

**Defect codes:** `SPF_MULTIPLE_RECORDS`, `ONE_CLICK_UNSUB_MISSING`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `permerror` | luxe-interiors.example |
| DKIM | `pass` | d=luxe-interiors.example s=li1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for luxe-interiors.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://luxe-interiors.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ❌ | missing "List-Unsubscribe-Post: List-Unsubscribe=One-Click" (required for bulk senders) |
| SPF_SINGLE_RECORD:luxe-interiors.example | ❌ | 2 v=spf1 TXT records at luxe-interiors.example — multiple records yield permerror (RFC 7208 §4.5) |

## Changes applied (in the sandbox)

1. ✅ TXT at luxe-interiors.example set to ["v=spf1 include:_spf.mailrelay-pro.example include:_spf.surveysnap.example ~all"]
2. ✅ headers added: List-Unsubscribe-Post

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | luxe-interiors.example |
| DKIM | `pass` | d=luxe-interiors.example s=li1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for luxe-interiors.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| LIST_UNSUBSCRIBE_PRESENT | ✅ | List-Unsubscribe present: <https://luxe-interiors.example/unsub> |
| ONE_CLICK_UNSUBSCRIBE | ✅ | RFC 8058 one-click unsubscribe supported |
| SPF_SINGLE_RECORD:luxe-interiors.example | ✅ | 1 SPF record at luxe-interiors.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of campaigns@luxe-interiors.example designates 198.51.100.10 as permitted sender)
 client-ip=198.51.100.10;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@luxe-interiors.example header.s=li1 header.a=rsa-sha256 header.b=RVAibcyK;
 spf=pass (mx.recipient-corp.example: domain of campaigns@luxe-interiors.example designates 198.51.100.10 as permitted sender)
 smtp.mailfrom=campaigns@luxe-interiors.example smtp.helo=mta1.mailrelay-pro.example;
 dmarc=pass (p=NONE) header.from=luxe-interiors.example header.d=luxe-interiors.example
```

</details>
