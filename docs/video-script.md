# Solution video script (≤5:00)

> Record at 1080p, terminal font ≥16pt. Pre-execute the demo run so the
> scrollback is ready; narrate live over it. Rehearse twice.

## 0:00–0:35 — The problem (no tech yet)

- "Since Google and Yahoo's bulk-sender crackdowns, small senders' mail silently
  lands in spam. No bounce, no error — just silence and lost revenue."
- "Diagnosing it means correlating three artifacts that don't explain each
  other — DNS records, message source, DMARC aggregate XML — across
  provider-specific rules. Consultants charge for exactly this."
- Show for ~4s each: a zone file, a DKIM-Signature header, a DMARC XML.
  "And this is the well-prepared customer. Most can't even produce these."

## 0:35–1:05 — The baseline, taken seriously

- "The obvious 2026 answer: paste everything into a frontier model. That's our
  baseline — same model as the agent, same evidence, same fix vocabulary, one
  shot. And on complete evidence it's *perfect*: 1.000 diagnosis F1 across 36
  trials. We know, because we fixed three bugs in our own eval spec until the
  baseline stopped being penalized for reading our ambiguities correctly."
- Show full-tier table (docs/comparison-full.md): "So is the agent pointless?
  Watch what happens when the evidence gets real."

## 1:05–2:45 — One realistic execution, end to end (agent, SPARSE c05 or c01)

- Show ticket.md: "publisher rotated DKIM keys after a security audit; DNS
  *looks* perfect. Sparse tier: no zone export, no received copy — just the
  ticket, the ESP dashboard, and DMARC reports."
- Walk the trajectory viewer (results/agent-sparse/.../trajectory.html):
  1. reads what little evidence exists, forms hypotheses;
  2. `dns_query` — pulls the live records itself;
  3. **`send_test_mail` — the lab computes real RFC verdicts:
     `dkim=fail (bad signature)` — record structurally perfect,
     cryptographically wrong**;
  4. `publish_pipeline_dkim_key` — typed, auditable fix;
  5. **re-sends: `dkim=pass`, DMARC pass, suite all green.**
- "It never asserts a fix worked — it re-sends mail and reads the verdict."
- Show report.md ~8s: "measured before/after — what a customer signs off on."

## 2:45–3:35 — The trap (hot-take setup)

- "One case is rigged: the customer begs — 'tell us what to change and we'll
  change it today.' The evidence: mail forwarded through an alumni relay. SPF
  softfails at the forwarder, DKIM survives, DMARC passes. Nothing is broken."
- Show the agent's actual `no_changes` reason text. "It reproduced the
  forwarding path experimentally and refused to widen SPF to an IP the customer
  doesn't control. Unnecessary changes score as failures — like in real life."
- "The sparse baseline? Fooled once — it confidently 'repaired' the healthy
  config. Sounding right is not the same as being right."

## 3:35–4:30 — Measured comparison + changelog

- Show the 2×2 (README results): "Complete evidence: a tie at the ceiling.
  Sparse evidence — what customers actually have: baseline still *sounds*
  right at 0.915 F1, but only 69% of its fixes work. The agent: 0.992 and
  **36 of 36 fixes verified green**. Six cases flip fail-to-pass, none flip
  down. k=3 trials, paired cases, ~$0.24 per case."
- "The changelog's removed experiment: we originally handed both arms the
  receiving server's Authentication-Results header — the diagnosis
  pre-computed. Deleting it is what made the task real."
- "And our favorite iteration: when agent and baseline failed *identically*,
  the bug was our taxonomy. Both models were lawyering our sentence correctly.
  At small N, your eval's first job is to debug itself."

## 4:30–5:00 — Close

- "Everything reruns from a clean clone — verified: the case builder validates
  every case is broken-as-authored AND solvable, and an oracle arm must score
  12/12 before a single token is spent. Every number traces to a run id in the
  repo, every agent to its full trajectory."
- Hot take (read it): "Tool agents don't beat frontier models at reading — they
  beat them at acting under missing information. If your users hand you
  complete, verified evidence, you need a prompt, not an agent. The failure
  mode to engineer against isn't hallucination; it's plausible advice that
  nothing ever checks."
