# Deliverability diagnosis — c11-forwarder-trap

*Produced by Deliverability Doctor (agent arm, claude-sonnet-5). Every verdict below was measured by sending test mail through a sandboxed copy of your infrastructure — no live systems were touched. A human reviews this report before any change is applied to production DNS or sending configuration.*

## Diagnosis

### Diagnosis: nothing is broken — this is a forwarding side effect, not a Papertrail misconfiguration

**What we checked:** SPF, DKIM, and DMARC for papertrail-receipts.example, live in DNS, plus a test send reproducing this client's exact delivery path.

- **SPF** — one clean record, `v=spf1 ip4:203.0.113.55 ~all`, correctly listing your real sending IP.
- **DKIM** — the `pt1` selector key published in DNS matches exactly what your pipeline signs with today. No rotation problem, no missing selector.
- **DMARC** — `p=quarantine` is published with aggregate reporting enabled, and it's working as intended.

**Why this one AP manager sees a spam banner:** her company's IT team auto-forwards her corporate mail to an old personal alumni-association address, and she reads everything there. We reproduced that exact hop in the lab (same relay IP/HELO your DMARC aggregate report shows for her traffic) and got:

- `spf=softfail` — expected and unavoidable: the forwarding relay isn't your infrastructure, so it can never satisfy SPF. This is true for every sender whose mail gets forwarded this way, not something specific to Papertrail.
- `dkim=pass`, **aligned** — your DKIM signature survives the forward untouched.
- `dmarc=pass` — DMARC only needs one aligned mechanism to pass, and DKIM covers it. **The message is not being quarantined by DMARC policy.**

Your DMARC aggregate report from this same week already shows this exact pattern for 42 messages (softfail SPF / pass DKIM / disposition=none), alongside 5,230 normal direct-path messages passing everything cleanly. Nothing changed on your end, and there's no evidence in the reports of anyone spoofing your domain.

**Conclusion:** the "could not be verified" banner and spam placement she's seeing are happening on the alumni-forwarding mailbox's side — most likely that provider treating mail relayed through an unfamiliar forwarding server with extra suspicion, independent of your (passing) DMARC result. That's a reputation/heuristic call on infrastructure you don't control, not an authentication failure you can fix by changing DNS or your pipeline.

**We made no changes** — your configuration is healthy, and altering SPF/DKIM/DMARC now would risk breaking the 5,230+ messages/week that already authenticate cleanly for everyone else.

**Recommended next step (outside DNS/pipeline):** have your CSM ask the client's AP manager to whitelist Papertrail's sending domain/address in the alumni-mailbox provider's filters, or — better — ask her corporate IT to have her read mail at her corporate address directly rather than via the personal forward, since that's the hop introducing the risk.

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

1. ✅ No changes: Full authentication chain verified healthy. Live DNS shows: SPF "v=spf1 ip4:203.0.113.55 ~all" (single record, correctly authorizes the pipeline's real sending IP, well under the 10-lookup limit), DKIM selector pt1 key in DNS matches exactly what the pipeline signs with (no rotation/mismatch), and DMARC "v=DMARC1; p=quarantine; rua=..." is published. A send_test_mail run reproducing the escalated client's exact path (ip=203.0.113.77, helo=fwd1.alumnimail-forwarding.example — her corporate IT's forwarding relay to her personal alumni-association mailbox, per pipeline.json/ticket) returned dkim=pass aligned=true and dmarc=pass, even though spf=softfail. This is the textbook forwarding pattern: the forwarding hop invalidates SPF (the relay isn't in Papertrail's SPF record, nor should it be), but the DKIM signature survives the forward untouched and is domain-aligned, so DMARC — which only needs one aligned pass — evaluates to pass with disposition=none. run_check_suite confirms allGreen:true with no failures. The DMARC aggregate report corroborates this is not new or isolated: 42 messages that week already show exactly this softfail-SPF/pass-DKIM/pass-DMARC pattern with disposition=none, alongside 5230 normal direct sends passing both. There is no misconfiguration to fix — the spam placement this one client sees is happening downstream of Papertrail's authenticated, DMARC-passing message, most likely the alumni-forwarding mailbox's own reputation/heuristic filtering of the forwarding relay itself, which is outside the sender's DNS/pipeline configuration.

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
