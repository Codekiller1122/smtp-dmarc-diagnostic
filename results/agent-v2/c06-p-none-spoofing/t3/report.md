# Deliverability diagnosis — c06-p-none-spoofing

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### What we found

Your IT provider was right that SPF and DKIM are configured correctly and passing — we independently verified this by sending live test mail through your pipeline and inspecting the receiving MTA's Authentication-Results: SPF passes (203.0.113.20 is authorized in your SPF record), DKIM passes (selector `mb1`'s DNS key matches the signing key exactly), and DMARC evaluates as an aligned pass. None of that was ever broken.

The problem is what happens to mail that *doesn't* pass. Your DMARC record was published as:

```
v=DMARC1; p=none; rua=mailto:dmarc@meridian-bank.example
```

`p=none` tells every receiving mailbox provider: "check this mail, but deliver it regardless of what you find." It's a monitoring-only setting, not an enforcement one.

Your own DMARC aggregate reports (which you attached, from Google and Yahoo, covering one day) show why this matters. Alongside ~4,200 legitimate emails from your real sending IP (all passing, all aligned), the same reports show over 30,000 emails in that single day claiming to be `meridian-bank.example`, sent from two unrelated IP addresses (192.0.2.66 and 192.0.2.109), failing SPF and DKIM outright — and every one of them was still marked "deliver" (`disposition=none`) because your policy told providers to do that. That's the phishing your customers forwarded you: it isn't slipping past your authentication, it is openly failing your authentication and being let through anyway because policy didn't tell providers to stop it.

### What we changed

We raised your DMARC policy to:

```
v=DMARC1; p=reject; sp=reject; pct=100; rua=mailto:dmarc@meridian-bank.example
```

We verified afterward, with a fresh test send through your actual pipeline, that your legitimate notifications still pass SPF, DKIM, and now DMARC at full enforcement with both identities aligned — this change costs you nothing on your genuine mail stream, since your existing SPF+DKIM setup was already aligned by design.

### What to watch next

- Ask providers you send through on your behalf (any marketing/notification tools, if applicable) to confirm they SPF- or DKIM-align as `meridian-bank.example`, since `p=reject` will now bounce anything that doesn't. Your reports show only one legitimate source (203.0.113.20), so this is likely a non-issue, but worth a week of watching your `rua` reports to confirm no legitimate stream gets caught.
- Keep monitoring aggregate reports for a week to confirm the two spoofing IPs' mail now shows `disposition=reject` instead of `none`, and that no new unaligned source appears.
- No changes were needed to your SPF record, DKIM keys, or signing pipeline — those were correctly configured throughout.

**Defect codes:** `DMARC_POLICY_WEAK`

## State when the ticket arrived

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | meridian-bank.example |
| DKIM | `pass` | d=meridian-bank.example s=mb1 (aligned) |
| DMARC | `pass` | policy p=none |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for meridian-bank.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=none) |
| SPF_SINGLE_RECORD:meridian-bank.example | ✅ | 1 SPF record at meridian-bank.example |

## Changes applied (in the sandbox)

1. ✅ TXT at _dmarc.meridian-bank.example set to ["v=DMARC1; p=reject; sp=reject; pct=100; rua=mailto:dmarc@meridian-bank.example"]

## State after remediation — verified by re-sending mail

| Mechanism | Verdict | Identity |
|---|---|---|
| SPF | `pass` | meridian-bank.example |
| DKIM | `pass` | d=meridian-bank.example s=mb1 (aligned) |
| DMARC | `pass` | policy p=reject |

| Requirement | Status | Detail |
|---|---|---|
| AUTH_ALIGNED_PASS | ✅ | at least one aligned mechanism passes for meridian-bank.example |
| DMARC_RECORD_PRESENT | ✅ | DMARC policy found (p=reject) |
| SPF_SINGLE_RECORD:meridian-bank.example | ✅ | 1 SPF record at meridian-bank.example |

**Overall:** ✅ all authentication and bulk-sender checks pass

<details>
<summary>Raw Authentication-Results from the final verification send</summary>

```
Received-SPF: pass (mx.recipient-corp.example: domain of notifications@meridian-bank.example designates 203.0.113.20 as permitted sender)
 client-ip=203.0.113.20;
Authentication-Results: mx.recipient-corp.example;
 dkim=pass header.i=@meridian-bank.example header.s=mb1 header.a=rsa-sha256 header.b=xufrCmrv;
 spf=pass (mx.recipient-corp.example: domain of notifications@meridian-bank.example designates 203.0.113.20 as permitted sender)
 smtp.mailfrom=notifications@meridian-bank.example smtp.helo=mail.meridian-bank.example;
 dmarc=pass (p=REJECT sp=REJECT) header.from=meridian-bank.example header.d=meridian-bank.example
```

</details>
