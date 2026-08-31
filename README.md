# Deliverability Doctor

**An agent that diagnoses why your email lands in spam — and proves every diagnosis by experiment.**

Given a customer's complaint ("our newsletters started going to junk"), their DNS
zone, a message sample, and their DMARC aggregate reports, Deliverability Doctor
forms hypotheses, **verifies each one by sending real mail through a sandboxed
SMTP lab and reading the authentication verdicts back**, applies typed fixes, and
re-sends until every check is green — or determines, with evidence, that nothing
is broken at all. The output is a diagnosis report a consultant would sign.

## Who has this problem?

Indie SaaS founders, small e-commerce shops, and one-person IT teams whose mail
suddenly lands in spam. Since Google's and Yahoo's bulk-sender requirements began
enforcement (Feb 2024, tightening through 2025-2026), a sender must keep SPF,
DKIM, DMARC, alignment, and unsubscribe headers simultaneously correct — and
when something breaks, the evidence is scattered across three artifacts that
don't explain each other:

- **DNS records** — where the misconfiguration usually lives,
- **received message headers** — where the verdicts appear (`Authentication-Results`),
- **DMARC aggregate reports** — raw XML "built for machines", arriving daily.

## What bottleneck makes it worth solving?

Correlating those three sources across provider-specific rules is forensic work.
The existing tool market splits into record checkers (MXToolbox — one source at
a time), placement testers (GlockApps — tells you *where*, not *why*), DMARC
dashboards (dmarcian — visibility, not diagnosis), and AI assistants that draft
a fix but never test it. What closes tickets is what a human deliverability
consultant does: cross-source diagnosis, then a **verified** repair. That
correlate-experiment-verify loop is the bottleneck — and it is exactly the shape
of work an agent with tools can do.

## How the agent works

```
             ┌──────────────────────── evidence ────────────────────────┐
  ticket.md  │  dns-zone.json  pipeline.json  headers.txt  dmarc/*.xml  │
             └──────────────────────────┬───────────────────────────────┘
                                        ▼
                              ┌──────────────────┐
              ┌──────────────►│      agent       │◄─────────────┐
              │               └────────┬─────────┘              │
     observations                      │ typed remediation      │ verdicts
              │                        ▼ actions                │
   ┌──────────┴─────────┐    ┌──────────────────┐    ┌──────────┴─────────┐
   │ dns_query          │    │ set_txt          │    │ send_test_mail     │
   │ (live zone state)  │    │ enable_dkim_...  │    │ → real SPF/DKIM/   │
   │                    │    │ add_headers ...  │    │   DMARC verdicts   │
   └────────────────────┘    │ no_changes       │    │ run_check_suite    │
                             └──────────────────┘    └────────────────────┘
                                   sandboxed copy of the customer's world
```

The lab is **fully offline**: a fixture-DNS resolver plus
[`mailauth`](https://github.com/postalsys/mailauth) (the Node standard for mail
authentication) computes genuine RFC 7208/6376/7489 verdicts — including the
SPF 10-lookup permerror and DKIM body-hash failures — against the case's zone.
No real domains, no live DNS, no credentials.

### Design choices, mapped to what they buy (Agent Solution & Engineering)

| Mechanism | Why it earns its place |
|---|---|
| **Experiment tools** (`send_test_mail`, `dns_query`, `run_check_suite`) | The agent verifies hypotheses instead of pattern-matching symptoms; fixes are confirmed by re-sending, not asserted. |
| **Typed remediation vocabulary** (7 actions, shared with the baseline) | Every state change is auditable and sandbox-contained; `Write`/`Edit`/`Bash` are disabled, so the trajectory IS the audit log. |
| **Structured submission** (`submit_diagnosis`) | Machine-scoreable output with per-defect evidence; no answer parsing, no LLM judging. |
| **Restraint as a feature** (`no_changes`) | The hard case rewards an agent that can say "nothing is broken" — unnecessary changes to a healthy config score as failures. |
| **Human-in-the-loop by construction** | Everything runs in a sandboxed copy; the report states that a human reviews it before anything touches production. |

## How it's evaluated

12 synthetic cases (`fixtures/cases/`), each authored as code with an answer key
and a **reference fix that provably reaches all-green** — the case builder
validates both directions on every rebuild. Defects span the real taxonomy:
lookup-limit blowouts, selector typos, stale rotated keys, ESP alignment
defaults, post-signing footer middleware, malformed records, missing bulk-sender
headers, a p=none domain under active spoofing, and one trap case where the
right answer is `NONE` (forwarding breaks SPF while DMARC still passes).

- **Primary metric:** micro-F1 over defect codes vs. the answer key — deterministic, no LLM judging.
- **Secondary:** resolution rate — after the arm's actions, does the full check suite pass (with case-specific conditions, e.g. "no changes" on the trap case)?
- **Baseline:** the same model, same evidence, same action vocabulary, same scorer — but one direct prompt, no tools, no iteration. The "paste it all into an AI chat" workflow.
- **k=3 trials per arm**; paired per-case comparison; the eval harness itself is validated by an `oracle` arm that replays reference answers and must score 12/12.

### Results (canonical runs in `results/`, 3 trials per case, claude-sonnet-5)

Two evidence tiers, same cases, same answer keys, same scorer:

| | Baseline (one prompt) | Agent | Change |
|---|---|---|---|
| **Full evidence** — diagnosis micro-F1 | 1.000 | 1.000 | tie at ceiling |
| **Full evidence** — verified resolution | 97% (one zero-action output) | **100%** | +3pp |
| **Sparse evidence** — diagnosis micro-F1 | 0.915 | **0.992** | +0.076 |
| **Sparse evidence** — verified resolution | **69%** (25/36) | **100%** (36/36) | **+31pp** |
| Sparse trap case (healthy config) | fooled once (modified it) | 3/3 correct `NONE`, zero changes | — |
| Cost per case | ~$0.035 | ~$0.21–0.25 | ~6× |
| Wall time per case | ~31s | ~94–103s | ~3× |

Per-case paired flip tables: [docs/comparison-full.md](docs/comparison-full.md) ·
[docs/comparison-sparse.md](docs/comparison-sparse.md). On the sparse tier,
**six cases flip fail→pass and none flip down**.

The two tiers tell one story. Given complete, clean evidence, a frontier-model
one-shot *reads* as well as the agent — we measured our own baseline to a
perfect diagnosis score (after fixing three spec bugs our eval-driven loop
caught; see the [changelog](CHANGELOG.md)). Strip the evidence to what a real
customer can produce, and the baseline keeps *sounding* right (F1 0.915) while
its unverified fixes stop working (69%) and it once "repaired" a healthy
system. The agent holds diagnosis at 0.992 and fixes 36/36 — because it can
acquire what it wasn't given (query DNS, send test mail, read verdicts) and
never reports a fix it hasn't watched turn green.

### Main failure mode observed

Under-reporting coexisting defects on multi-defect cases: one sparse-tier trial
(c10 t3) reported the SPF defect but missed the co-occurring unaligned-DKIM
defect (still fixed everything — the completeness rule usually, not always,
catches it). The baseline's characteristic failure is different in kind:
**plausible advice that nothing checks** — zero-action outputs, invented fix
values, and one confident repair of a system that wasn't broken.

### Hot take

**The baseline you should fear most is the one your own eval improvements keep
making stronger.** Three of our "agent iterations" turned out to be eval-spec
repairs — and every one of them raised the *baseline's* score (0.896 → 1.000),
because both arms were correctly lawyering ambiguities we had written. Tool
agents don't beat frontier models at reading; they beat them at **acting under
missing information**. If your users hand you complete, pre-verified evidence,
you don't need an agent — you need a prompt. Design agents (and their evals)
for the evidence people actually have, and treat *plausible-but-unchecked
advice* — not hallucination — as the failure mode to engineer against.

## Ground-rules compliance

Everything is synthetic (`.example` domains, generated keys, authored reports);
consequential actions exist only inside the per-run sandbox; the deliverable
report requires human review before real-world application; no credentials in
the repo (auth via gitignored `.env`).

## Bonus: live mode on a real domain

The same agent brain runs against real public DNS, diagnosis-only:

```bash
pnpm live yourdomain.com
```

It walks the live SPF chain against the RFC 7208 lookup limit, probes 20 common
DKIM selector names, reads the DMARC policy, and produces an advisory report —
recommendations, never applied changes, with every observed DNS answer logged
to `dns-log.json` as the evidence of record. Included real run:
[results/live-dovercrest/report-live.md](results/live-dovercrest/report-live.md)
— a correct `NONE` verdict on a healthy real-world domain (dovercrest.com, run
with the owner's permission), with staged hardening recommendations and an
explicit list of what cannot be assessed from outside. The eval never uses live
mode; it exists to show the engine transfers beyond fixtures — judges can point
it at any domain they own.

## Tooling disclosure

- **Coding agent used to build this project:** Claude Code (Anthropic), model
  Claude Fable 5, driving the full build — lab, fixtures, harness, arms, docs —
  under human direction and review. Nothing in this repository predates the
  competition; every component was written during the sprint (the only
  pre-existing assets are public npm dependencies, used per their licenses).
- **Product agents (the solution itself):** Claude Agent SDK (TypeScript),
  model `claude-sonnet-5` for both the baseline and agent arms. Full
  trajectories for every product-agent run are in `results/*/​*/t*/trajectory.jsonl`
  (with clickable `trajectory.html` renders).

## Run it

See [REPRODUCE.md](REPRODUCE.md). Improvement history with evidence:
[CHANGELOG.md](CHANGELOG.md).
