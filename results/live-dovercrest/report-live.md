# Live deliverability diagnosis — dovercrest.com

*Advisory mode: diagnosed from live public DNS on Mon, 31 Aug 2026 11:03:00 GMT. Nothing was modified; every recommendation requires the domain owner (a human) to review and apply. All 24 DNS answers observed are preserved in dns-log.json.*


### Dovercrest.com — Live Email Authentication Posture

**Scope note:** this check queried live public DNS only (apex TXT, `_dmarc.dovercrest.com` TXT, MX, the SPF include chain, and 20 candidate DKIM selectors). It cannot see your actual sending pipeline, message headers, or DMARC aggregate report contents — those limits are called out explicitly below wherever they matter.

### What's working

**SPF — healthy.**
```
dovercrest.com. TXT "v=spf1 include:_spf.google.com ~all"
```
This authorizes Google Workspace, which matches your MX (`smtp.google.com`) — the SPF record covers the mail server you're actually using. Walking the chain:
- `include:_spf.google.com` → 1 lookup
- That record (`v=spf1 ip4:... ip6:... ~all`) contains only `ip4`/`ip6` ranges and no further includes — 0 additional lookups

**Total: 1 of 10 DNS lookups used.** Nowhere near the RFC 7208 limit, and only one `v=spf1` record is published at the apex, so there's no lookup-limit or duplicate-record risk.

**DKIM — key published and aligned.**
`google._domainkey.dovercrest.com` publishes a well-formed RSA key:
```
v=DKIM1;k=rsa;p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...
```
Signing as `d=dovercrest.com` with a selector hosted in your own zone is DKIM-aligned by design for DMARC purposes. I probed 19 other common selector names (default, selector1/2, k1–k3, s1/s2, smtp, mail, dkim, mx, zoho, pm, mandrill, everlytickey1, krs, api, em) and none of them resolve — so "google" is the only DKIM key currently published.

**DMARC — present and aligned, but not enforcing.**
```
_dmarc.dovercrest.com. TXT "v=DMARC1; p=none; rua=mailto:bb580a4fa47a43a6b64b9512f0c4d7fa@dmarc-reports.cloudflare.net"
```
Given the aligned SPF and DKIM above, legitimate Google Workspace mail from dovercrest.com will pass DMARC. The record itself is correctly formed and is already collecting aggregate reports (routed through a Cloudflare-hosted DMARC report processor at the `rua` address — that's just a reporting intermediary, not a problem).

### What to tighten (recommendations, not confirmed defects)

1. **`p=none` provides no enforcement.** It tells receivers to report on failures but not to quarantine or reject spoofed/failing mail. I have no visibility into your aggregate report contents, so I can't confirm whether spoofing is actually happening — but as a matter of hardening, once you've confirmed a few weeks of reports show only your legitimate Google-sent mail passing, move to:
   ```
   _dmarc.dovercrest.com. TXT "v=DMARC1; p=quarantine; pct=100; rua=mailto:bb580a4fa47a43a6b64b9512f0c4d7fa@dmarc-reports.cloudflare.net"
   ```
   and later to `p=reject` once you're confident nothing legitimate is breaking.

2. **SPF ends in `~all` (softfail), not `-all` (hardfail).** This is Google's own recommended default and is a reasonable safe choice, but it means unauthorized senders are marked suspect rather than firmly rejected at the SPF layer. Only tighten to `-all` once you're certain every legitimate sending source is enumerated in the record (see next point) — doing so prematurely would risk breaking mail from a source you forgot to include.

### What DNS cannot tell you — please verify directly

- **Is Google Workspace your only sending source?** The SPF record and the DKIM selector inventory both show only Google Workspace infrastructure. If you also send marketing/transactional mail through any other platform (an ESP, a helpdesk tool, a CRM, etc.) under the dovercrest.com domain, that traffic is **not currently covered** — it would softfail SPF and have no DKIM signature, so it would very likely fail DMARC alignment too. This report can't confirm whether such a source exists; only you know what actually sends mail. If one does, it needs its own `include:`/`ip4:` term in the SPF record and its own DKIM selector published.
- **Does outbound mail actually sign with the published `google` key?** DNS shows a key is published; it can't show whether the live signing key on outgoing mail matches it (that would show up as `dkim=fail (bad signature)` only on an actual message). Worth spot-checking a real header (e.g. via Gmail's "Show original") to confirm `dkim=pass` and `d=dovercrest.com`.
- **Bulk-sender requirements (Google/Yahoo): `List-Unsubscribe` and one-click (`List-Unsubscribe-Post`, RFC 8058).** These live in message headers, which are invisible to a DNS check. If you send bulk/marketing mail from this domain, confirm with your sending platform that both headers are present on every bulk message — this is a hard requirement for inboxing at Gmail/Yahoo once you cross their bulk-sender thresholds.

### Bottom line
Nothing broken is visible from DNS today — SPF, DKIM, and DMARC are present, well within limits, and mutually aligned for your known sending source (Google Workspace). The main real risk is invisible from outside: an unaccounted-for second sending platform. Confirm your full sending inventory, and plan a staged DMARC ramp from `p=none` to `p=reject`.


**Defect codes:** `NONE`
