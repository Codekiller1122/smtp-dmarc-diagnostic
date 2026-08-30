# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Diagnosis: nothing is broken in your sending configuration

Good news: we verified every layer of your authentication setup for `papertrail-receipts.example` and it's healthy. There's no DNS record or pipeline change to make here.

**What we checked:**
- **SPF** — `v=spf1 ip4:203.0.113.55 ~all` is a single, well-formed record authorizing your actual sending IP. Passes cleanly for all normal mail.
- **DKIM** — selector `pt1` is signing correctly, and the public key in DNS matches your signing key exactly (no rotation drift).
- **DMARC** — `p=quarantine` is published and enforced; your aggregate report from Google shows 5,230 messages this period, all passing DMARC with disposition `none`.

**What's actually happening to this client:** her company's IT set up mail forwarding from an old alumni-association address to her personal mailbox. That forwarding hop relays your mail from `fwd1.alumnimail-forwarding.example` (203.0.113.77) instead of your own sending IP — an IP your SPF record naturally doesn't (and shouldn't) authorize. That's expected: forwarding breaks SPF for everyone, it's not specific to you.

Critically, it does **not** break DMARC: DKIM signs the message headers and body, travels through the forward untouched, and still validates. We confirmed this two ways:
1. Replayed her exact message through our lab — result: `spf=softfail`, `dkim=pass (aligned)`, **`dmarc=pass`**.
2. Your own DMARC aggregate report shows the same pattern for that forwarder's IP: SPF softfail, DKIM pass, disposition `none` (i.e., not quarantined) — for all 42 messages that took that path.

So her mail is passing DMARC and isn't being quarantined by your policy. The "could not be verified" banner she's seeing is her personal mailbox provider choosing to flag the SPF softfail on the forwarded copy in its UI — a receiving-side display decision on a message that already authenticates, not a deliverability defect on your end.

**Recommendation:** no DNS or pipeline changes needed. If you want to placate this specific client, the durable fix is on their side — ask their IT to have the forwarder rewrite the envelope sender (SRS) or ask her to whitelist your domain in her personal mailbox's sender settings. Nothing about your setup needs to change, and your other clients (receiving mail directly, not through a forward) are seeing exactly the clean authentication your dashboard reports.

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

1. ✅ No changes: Papertrail's authentication setup is healthy: SPF (ip4:203.0.113.55 ~all), DKIM (selector pt1, key in DNS matches the signing key), and DMARC (p=quarantine) are all correctly published and verified live. The aggregate DMARC report and a lab test mail both show that normal sends (from 203.0.113.55) pass SPF+DKIM+DMARC cleanly. The AP manager's copy is a forwarded message (via fwd1.alumnimail-forwarding.example / 203.0.113.77, per her IT's alumni-association forwarding rule) — forwarding relays from an IP not in Papertrail's SPF record, so SPF softfails on that path, exactly as seen in both the DMARC aggregate (42 msgs, ip 203.0.113.77, spf=softfail, dkim=pass) and a lab-simulated resend of the exact same message (spf=softfail, dkim=pass aligned=true, dmarc=pass). Because DKIM signs the full header/body and survives forwarding untouched, DMARC still evaluates to an aligned pass overall (disposition=none in both DMARC records). The "could not be verified" banner she's seeing is a side-effect of her personal mailbox provider's handling of the SPF softfail on the forwarded copy, not a defect in Papertrail's sending configuration — no change to Papertrail's DNS or pipeline would fix a receiving-side rendering choice on a message that already passes DMARC.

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
