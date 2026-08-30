# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

**Diagnosis: nothing is broken on your side — no changes made.**

I reproduced the exact path from the AP manager's screenshot (mail relayed through `fwd1.alumnimail-forwarding.example`, the forwarder tied to the alumni-association address her IT set up) and checked it against your live DNS and pipeline.

**What's actually happening:** Her company's IT forwards mail from her old alumni-association address to her personal mailbox. When any mail is forwarded like that, the forwarding server resends it from *its own* IP address — an IP your SPF record can never authorize, no matter what you publish, because you don't control that forwarder. This is a universal side effect of mail forwarding, not a Papertrail configuration problem.

The reason this normally doesn't matter is DMARC: it accepts a pass from *either* SPF or DKIM. Your DKIM signature (selector `pt1`) is correctly configured, matches the key published in DNS, and survives forwarding untouched — so DMARC evaluates to **pass** even on the forwarded copy. I confirmed this two ways:

1. A live test send through your pipeline on that exact forwarder path came back `dkim=pass (aligned)`, `dmarc=pass`.
2. Your own Google DMARC aggregate report shows the same thing happening in production: 42 messages relayed through that forwarder IP show `spf=fail` but `dkim=pass`, and — critically — **disposition=none** for every one of them. Google is not quarantining or rejecting this traffic.

So your sending domain's authentication is not the cause of what she's seeing. The "could not be verified" banner is most likely being generated downstream, inside her personal mailbox provider, after the alumni forwarder relays the message on — something outside your DNS/pipeline and outside what a sender-side fix can touch.

**What I checked and found healthy (no action needed):**
- SPF record: single, valid, correctly scoped to your sending IP.
- DKIM: signing correctly, key in DNS matches signing key, body hash intact (no post-send tampering).
- DMARC: `p=quarantine` published, passing in both live tests and real-world aggregate data.
- You are not currently a "bulk sender" by volume/pattern, so the Google/Yahoo one-click unsubscribe requirements don't apply yet.

**Suggested next step (not a technical fix, a conversation):** Ask the AP manager to check the "show original" from *inside her personal mailbox* (not the corporate relay) and share what her provider's own Authentication-Results header says. If her provider is misjudging a DMARC-pass message, that's a report to file with that mailbox provider, not a change on your end. Loosening your SPF record to try to cover the forwarder is not recommended — it wouldn't fix a downstream provider's decision and would weaken your protection against actual spoofing.

**Defect codes:** `NONE`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | papertrail-receipts.example |
| DKIM | `pass` | d=papertrail-receipts.example s=pt1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for papertrail-receipts.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:papertrail-receipts.example | ✅ | 1 SPF record at papertrail-receipts.example |

## Changes applied (in the sandbox)

1. ✅ No changes: Full diagnostic pass shows a healthy configuration: SPF, DKIM, and DMARC are all correctly published, and run_check_suite reports allGreen with zero failures. The customer's own aggregate DMARC data and a live send_test_mail reproducing the reported path (HELO fwd1.alumnimail-forwarding.example, IP 203.0.113.77) both show DMARC passing via aligned DKIM even though SPF softfails on that forwarded hop — this is the expected, benign effect of the client's personal-mailbox forwarding rule (a third party relaying from its own IP can never be authorized by the sender's SPF record), and it is not causing rejection or quarantine (disposition=none in both the live test and the aggregate report). No fix is warranted; changing anything here (e.g. loosening SPF) would not address the reported symptom and could weaken protection.

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `softfail` | papertrail-receipts.example |
| DKIM | `pass` | d=papertrail-receipts.example s=pt1 (aligned) |
| DMARC | `pass` | policy p=quarantine |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for papertrail-receipts.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=quarantine) |
| SPF_SINGLE_RECORD:papertrail-receipts.example | ✅ | 1 SPF record at papertrail-receipts.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: softfail (mx.recipient-corp.example: domain of transitioning receipts@papertrail-receipts.example does not designate 203.0.113.77 as permitted
 sender) client-ip=203.0.113.77;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@papertrail-receipts.example header.s=pt1 header.a=rsa-sha256 header.b=Jp4d5XB4;
 spf=softfail (mx.recipient-corp.example: domain of transitioning receipts@papertrail-receipts.example does not designate 203.0.113.77 as permitted sender)
 smtp.mailfrom=receipts@papertrail-receipts.example smtp.helo=fwd1.alumnimail-forwarding.example;
 dmarc=pass (p=QUARANTINE) header.from=papertrail-receipts.example header.d=papertrail-receipts.example
```

</details>
