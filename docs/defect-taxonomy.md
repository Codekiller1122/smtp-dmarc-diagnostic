# Defect taxonomy

Diagnoses must use these codes. A case may have multiple defects. If the evidence
shows the sender's configuration is healthy and the reported symptom has a benign
explanation, the correct diagnosis is the single code `NONE`.

| Code | Meaning |
|---|---|
| `SPF_LOOKUP_LIMIT` | The SPF record requires more than 10 DNS lookups to evaluate (RFC 7208 §4.6.4), yielding `permerror`. |
| `SPF_MULTIPLE_RECORDS` | More than one `v=spf1` TXT record is published at the same name (RFC 7208 §4.5), yielding `permerror`. |
| `SPF_SYNTAX_ERROR` | The SPF record is malformed (bad mechanism/term syntax), yielding `permerror`. |
| `SPF_MISSING_INCLUDE` | The SPF record does not authorize the service that actually sends the mail (missing/wrong include or ip4), so SPF fails or softfails. |
| `DKIM_MISSING` | The sending pipeline does not DKIM-sign mail at all. |
| `DKIM_SELECTOR_MISSING` | Mail is signed with a selector that has no key published in DNS (`dkim=neutral (no key)`). |
| `DKIM_KEY_MISMATCH` | The public key in DNS does not match the private key used for signing (`dkim=fail (bad signature)`), e.g. stale record after key rotation. |
| `DKIM_BODY_MODIFIED` | The message body is altered after signing (footer/tracking middleware), so the body hash no longer verifies. |
| `DMARC_MISSING` | No DMARC record is published for the From domain. |
| `DMARC_ALIGNMENT_SPF` | The envelope sender (return-path) is an unaligned domain **by configuration** — e.g. the ESP's default bounce domain — while no mechanism in the configuration is aligned-by-design and passing. Report it when the configuration itself contains no aligned SPF identity AND DMARC is failing at ticket time. Do NOT report the normal ESP bounce-domain pattern when the configuration also has an aligned-by-design DKIM signature (even one temporarily broken by a separately-reported defect such as a missing/stale key — fixing that defect restores an aligned pass, so the SPF identity is not a defect). |
| `DMARC_ALIGNMENT_DKIM` | DKIM signing uses an unaligned domain **by configuration** — e.g. signing as the ESP's own domain — while DMARC is failing at ticket time. Same principle as above: this code describes an identity that is unaligned by design, never an aligned-by-design signature that is temporarily broken by another reported defect. |

**Assessment rule:** diagnose the state **as the ticket arrived**. Report every
defect present in that state, even ones that would stop mattering once another
reported defect is fixed. A complete diagnosis names all coexisting defects.
| `DMARC_POLICY_WEAK` | DMARC policy is `p=none` while report evidence shows active spoofing of the domain, leaving recipients unprotected. |
| `LIST_UNSUB_MISSING` | Bulk sender without any valid `List-Unsubscribe` header (Google/Yahoo bulk-sender requirement). Use this code when the header is absent entirely; it subsumes the one-click requirement. |
| `ONE_CLICK_UNSUB_MISSING` | Bulk sender whose `List-Unsubscribe` header exists but lacks RFC 8058 one-click support (`List-Unsubscribe-Post`). Only use when `List-Unsubscribe` itself is present. |
| `NONE` | Nothing is broken in the sender's configuration; the reported symptom has a benign cause (e.g. mail forwarding breaking SPF while DKIM keeps DMARC passing). |
