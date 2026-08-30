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
| `DMARC_ALIGNMENT_SPF` | SPF passes only for an unaligned domain (e.g. the ESP's bounce domain) AND this gap is load-bearing: no aligned mechanism passes (or would pass once the other reported defects are fixed), so the misalignment itself keeps DMARC failing. Do NOT report for the normal ESP bounce-domain pattern when an aligned DKIM signature passes or will pass after the reported fixes. |
| `DMARC_ALIGNMENT_DKIM` | DKIM passes only for an unaligned signing domain (e.g. the ESP's domain) AND this gap is load-bearing for DMARC (see above). Do NOT report unaligned-but-passing DKIM as a defect when another aligned mechanism carries DMARC. |
| `DMARC_POLICY_WEAK` | DMARC policy is `p=none` while report evidence shows active spoofing of the domain, leaving recipients unprotected. |
| `LIST_UNSUB_MISSING` | Bulk sender without any valid `List-Unsubscribe` header (Google/Yahoo bulk-sender requirement). Use this code when the header is absent entirely; it subsumes the one-click requirement. |
| `ONE_CLICK_UNSUB_MISSING` | Bulk sender whose `List-Unsubscribe` header exists but lacks RFC 8058 one-click support (`List-Unsubscribe-Post`). Only use when `List-Unsubscribe` itself is present. |
| `NONE` | Nothing is broken in the sender's configuration; the reported symptom has a benign cause (e.g. mail forwarding breaking SPF while DKIM keeps DMARC passing). |
