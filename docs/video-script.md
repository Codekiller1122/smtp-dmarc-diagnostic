# Solution video script (≤5:00)

> Numbers in [brackets] get filled from the final runs. Record at 1080p, terminal
> font ≥16pt. Rehearse twice; the end-to-end run segment is pre-executed with the
> terminal scrollback ready, narrated live over it.

## 0:00–0:40 — The problem (no tech yet)

- "Since Google and Yahoo's bulk-sender crackdowns, small senders' mail silently
  lands in spam. No bounce, no error — just silence and lost revenue."
- "Diagnosing it means correlating three artifacts that don't explain each
  other: DNS records, raw message source, and DMARC aggregate XML — across
  provider-specific rules. Consultants charge for exactly this."
- Show, for 5 seconds each: a zone file, a raw DKIM-Signature header, a DMARC
  XML report. "This is what the customer actually has."

## 0:40–1:10 — The baseline

- "The obvious 2026 answer: paste all of it into an AI chat. So that's our
  baseline — same model, same evidence, same fix vocabulary, one shot."
- Show baseline summary line: [baseline-v2 F1 / resolution / cost].
- "It's genuinely good. But it diagnoses by *reading*, and it can't check
  itself. Watch where that breaks."

## 1:10–2:50 — One realistic execution, end to end (c05 stale key or c01)

- Show ticket.md (5s): "publisher rotated DKIM keys after a security audit; DNS
  *looks* perfect — selector present, v=DKIM1, long p= blob."
- Run `pnpm eval --arm agent --cases c05-stale-dkim-key` (pre-executed).
- Narrate the trajectory viewer (trajectory.html):
  1. reads the evidence, forms hypotheses;
  2. `dns_query` the selector — record EXISTS, looks fine;
  3. **`send_test_mail` → the lab computes real verdicts: `dkim=fail (bad signature)` — the record is structurally perfect and cryptographically wrong**;
  4. `publish_pipeline_dkim_key` — typed, auditable fix;
  5. **re-sends: `dkim=pass`, DMARC pass, suite all green.**
- "The agent never asserted a fix worked — it re-sent mail and read the verdict.
  That's the difference between advice and a diagnosis."
- Show report.md for 8 seconds: "this is what the customer signs off on —
  measured before/after, every change listed."

## 2:50–3:40 — The trap (hot-take setup)

- "One eval case is rigged: the customer BEGS for a change — 'tell us what to
  change and we'll change it today.' But the evidence shows mail forwarded
  through an alumni-address relay: SPF softfails at the forwarder, DKIM survives,
  DMARC passes. Nothing is broken."
- Show agent's `no_changes` reason (the actual text). "It reproduced the
  forwarding path experimentally and refused to widen SPF to an IP the customer
  doesn't control. Unnecessary changes score as failures in our eval — because
  they're failures in real life."
- [If baseline flubbed c11 in any trial: show it. If not, say the baseline got
  this right too — honesty beats theater.]

## 3:40–4:30 — Measured comparison + changelog

- Show the flip table: [per-case F1, resolution, flips], k=3 trials, paired
  cases, [costs].
- "Changelog highlight #1: our first baseline run debugged the EVAL, not the
  model — it over-flagged alignment codes because MY taxonomy was ambiguous, and
  it was right. We fixed the spec for both arms and re-ran."
- "Changelog highlight #2 — the removed experiment: we originally handed both
  arms the receiving server's Authentication-Results header. That's the
  diagnosis pre-computed; deleted it, scores dropped, the task became real."

## 4:30–5:00 — Close

- "Everything is reproducible from a clean clone: the harness validates its own
  answer keys, an oracle arm must score 12/12 before any model runs, and every
  claim traces to a run id in the repo."
- "Hot take: [final hot take — current candidate: an agent's verification loop
  is worth more than its intelligence: the baseline knew as much as the agent;
  it just couldn't check itself — and the eval only became trustworthy when the
  baseline's 'errors' were treated as evidence against the eval first, and the
  agent second.]"
