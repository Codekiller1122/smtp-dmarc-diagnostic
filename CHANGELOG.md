# Improvement Changelog

Every entry records what was tried, why, the measured result, and the decision.
The eval never changed shape mid-flight: 12 cases, defect-code micro-F1 (primary)
and resolution rate (secondary), identical for every arm. Evidence for each entry
lives in git history and `runs/`.

---

## 0. Lab core — prove the verdicts are real before anything else

**What/why:** Before designing any agent, built the offline lab (fixture-DNS
resolver + `mailauth`) and smoke-tested six defect archetypes, because if the
sandbox can't compute genuine RFC-grade SPF/DKIM/DMARC verdicts, every later
number would be theater.

**Evidence:** `pnpm lab:smoke` (commit `67149a9`) — real verdicts including
`spf=permerror ("Too many DNS requests")` from the RFC 7208 lookup-limit engine
and the forwarded-mail case where SPF softfails while DMARC passes.

**Learning that shaped the cases:** a DKIM key mismatch alone does NOT break
DMARC when SPF is aligned — receivers accept on the surviving aligned mechanism.
Realistic key-rotation incidents therefore pair with ESP return-paths (unaligned
SPF), which is exactly how they present in the wild.

**Decision:** kept; this became the shared verification engine for cases,
scorer, and the agent's own experiment tools.

## 1. Case authoring — the validation harness caught my own bugs

**What/why:** Authored 12 cases as code (`src/fixtures/`), each with an answer
key and a reference fix, validated two ways on every build: the case must be
broken-as-authored, and the reference fix must reach all-green.

**Evidence:** commit `950b341`; `pnpm build:cases` prints the verdict signature
per case.

**What the harness caught (both would have silently corrupted the eval):**
1. SPF evaluates left-to-right and short-circuits on match — my "lookup-limit"
   cases initially PASSED because the matching include sat before the chain
   that was supposed to blow the limit.
2. `ip4=1.2.3.4` (equals, not colon) is not a syntax error — RFC 7208 §6 parses
   it as an unknown *modifier*, which is ignored. The syntax-error case now uses
   `ipv4:` (invalid mechanism name), which genuinely permerrors.

**Decision:** kept; case validation runs on every fixture rebuild.

## 2. Oracle self-test — score the answer key before spending a token

**What/why:** Added an `oracle` arm that plays the reference answers back
through the full pipeline (materialize → actions → score → resolution), because
a broken scorer would invalidate every comparison and graders are the most
common silent failure in small evals.

**Evidence:** `pnpm eval --arm oracle` → 12/12, F1 1.000, resolution 100%,
$0.00 (`runs/oracle-selftest/`, commit `7c576d0`).

**Decision:** kept as a permanent harness self-test; judges can run it first.

## 3. Baseline pre-registered before any agent existed

**What/why:** Froze the baseline (one direct prompt with ALL evidence pasted
in — ticket, zone, pipeline view, received headers, DMARC XMLs, taxonomy, the
same remediation vocabulary — no tools, one turn) and ran it 12 cases × 3
trials BEFORE the agent's first run or any agent iteration, so the comparison
target is fixed in git history and cannot drift to flatter the agent. (The
agent arm's initial scaffold was committed alongside, but never executed or
tuned before these numbers landed.)

**Evidence:** `runs/baseline-prereg/summary.json` — micro-P 0.862, micro-R
0.933, **micro-F1 0.896**, resolution 94% (34/36 trials), $1.35 total, ~33s/run.
Notable: c12 trial 1 returned an unparseable response (F1 0, unresolved) — the
one-shot pattern has no retry path; 35/36 parse reliability is itself a finding.

**Decision:** superseded by entry 4 — reading the failure transcripts exposed
two defects in the TASK SPEC, not the model.

## 4. The first baseline run was diagnosing my eval, not just the cases

**What/why:** Read all 36 baseline transcripts (scores are never taken at face
value). Two systematic issues, both mine:

1. **Taxonomy ambiguity.** The baseline "over-flagged" `DMARC_ALIGNMENT_SPF` on
   c01/c05/c08 in 9/9 trials — but that was a *defensible literal reading* of my
   taxonomy: SPF genuinely doesn't align in those cases (normal ESP
   bounce-domain pattern); it just isn't load-bearing once the real defect is
   fixed. Penalizing a correct reading of an ambiguous spec is a grader bug.
   Fixed by making the alignment codes explicitly load-bearing-only, for both
   arms.
2. **Evidence leakage.** `headers.txt` included the receiving MTA's
   `Authentication-Results` — the diagnosis pre-computed. Unrealistic for the
   target user (spam-folder victims get no bounces and no receiving-side
   verdicts) and it nullified measurement-as-a-skill. Removed; the sample is now
   the raw signed message plus delivery trace, which a customer can actually
   produce.

**Evidence:** commit history (this commit); superseded run preserved intact at
`runs/baseline-prereg/`.

**Decision:** re-froze the task spec and re-ran the baseline from scratch as
`baseline-v2` — still before the agent's first execution. Lesson: with a small
N, the first eval run's job is to debug the eval; treating my own answer keys
as infallible would have shipped a rigged-looking comparison.

## 5. Baseline v2 results — and one more fixture impossibility

**Evidence:** `runs/baseline-v2/summary.json` — micro-P **1.000**, micro-R
0.850, **micro-F1 0.919**, resolution 89% (32/36), $1.43, ~33s/run. The
taxonomy fix eliminated over-flagging entirely (precision 0.862 → 1.000).
Remaining failures: partial recall on two multi-defect cases, one empty
response (c06 t1 — second unparseable one-shot in 72 trials), and a consistent
3/3 miss of `DMARC_MISSING` on c07.

**What the c07 transcripts exposed:** my fixture, not the model. c07 shipped a
DMARC aggregate report for a domain that publishes NO DMARC record — impossible
(reports are mailed to the record's `rua=` address; no record, no reports) —
and the report's `policy_published` block actively told both arms a `p=none`
record existed. The baseline believed my forged evidence over the zone file.
In reality the ABSENCE of aggregate reports is the telltale.

**Decision:** removed c07's report (the ticket now says they've never received
one); case builder now cleans stale report files. Re-ran the full baseline a
final time as `baseline-v3` — the canonical pre-registered target — still
before the agent's first full run (only three single-case machinery probes had
executed: `runs/agent-probe*`, scoring 3/3 perfect).

## 6. Baseline v3 — canonical pre-registered comparison target

**Evidence:** `runs/baseline-v3/summary.json` (copied to `results/baseline-v3/`)
— micro-P **1.000**, micro-R 0.933, **micro-F1 0.966**, resolution **100%**
(36/36), $1.25 total (~$0.035/case), ~34s/run. Only imperfections: incomplete
multi-defect diagnosis — c03 t1 and c10 t1–t3 each report the primary defect
but miss the coexisting alignment gap (F1 0.67, still resolved).

**Learning worth stating plainly:** every honest spec fix made the baseline
STRONGER — 0.896 → 0.919 → 0.966 across the three runs. On clean, complete,
correctly-labeled evidence, a frontier model one-shot is close to sufficient
for this suite. Whatever the agent adds must therefore show up in completeness
on multi-defect cases, run-to-run consistency (the one-shot produced 2
unparseable responses across the 72 superseded trials), and the difference
between ASSERTED fixes and VERIFIED ones — not in raw diagnostic IQ.

## 7. Agent v1: a dead heat — and what identical failures prove

**What/why:** First full agent run (12×3, same model/evidence/vocabulary as the
baseline, plus the experiment tools).

**Evidence:** `runs/agent-v1/summary.json` — micro-P 1.000, micro-R 0.933,
**micro-F1 0.966**, resolution 100%, $6.95 (~$0.19/case), ~91s/run. Identical
headline numbers to baseline-v3 — and imperfect on the IDENTICAL trials
(c03 t1, c10 t1–t3), each missing the same coexisting alignment code, at 5.6×
the cost.

**Diagnosis:** when two independent arms fail on exactly the same items in
exactly the same way, suspect the spec before the models. Reading my taxonomy
against my own gold keys confirmed it: the "load-bearing" clause I added in
entry 4 said not to report alignment gaps that "will pass after the reported
fixes" — which on c10 *contradicts the gold key* (after adding the missing SPF
include, SPF aligns, so the clause tells a careful reader to omit
`DMARC_ALIGNMENT_DKIM` — the code my key demands). Both arms lawyered my
ambiguous sentence correctly; my answer key didn't.

**Decision:** replaced the clause with a principle that derives every gold key
cleanly — alignment codes flag identities that are unaligned **by
configuration** (ESP defaults), never aligned-by-design mechanisms temporarily
broken by a separately-reported defect — plus an explicit assess-at-ticket-time
completeness rule. Taxonomy is shared task spec, so the baseline gets a final
re-run (v4) as the canonical target, and the agent iterates (v2) with a
matching completeness emphasis in its instructions.

## 8. Baseline v4 — the one-shot saturates diagnosis on complete evidence

**Evidence:** `runs/baseline-v4/summary.json` (→ `results/baseline-v4/`) —
micro-P/R/F1 **1.000 / 1.000 / 1.000**, resolution 97% (35/36), $1.48. The
single failure is instructive: on c09 t1 the baseline diagnosed perfectly and
then emitted ZERO remediation actions — correct analysis, incomplete output,
and nothing in a one-shot pipeline notices, because nothing re-checks.

**Learning:** with complete, clean evidence and an unambiguous taxonomy, the
one-shot frontier baseline is at the diagnosis ceiling. The honest conclusion
is not "agents don't help"; it is that this tier of the eval measures
*reading*, and complete evidence is a luxury the real user rarely has. Two
implications follow: (1) the agent's measurable edge on this tier is verified
remediation and output completeness, not diagnosis; (2) the eval needs a tier
that models the actual customer — sparse evidence — where information must be
*acquired*, not just read. That tier is entry 10.

## 9. Agent v2 (ticket-time completeness rule) — full tier saturated by both arms

**What/why:** One instruction-level iteration from the entry-7 diagnosis: added
the assess-at-ticket-time completeness rule ("which coexisting defect would a
second consultant find?") to the agent's instructions.

**Evidence:** `runs/agent-v2/summary.json` (→ `results/agent-v2/`) — micro-P/R/F1
**1.000/1.000/1.000**, resolution **100%** (36/36, all trials perfect), $7.61
(~$0.21/case), ~94s/run. Versus baseline-v4: identical diagnosis F1 (both at
ceiling), +3pp resolution (the baseline's zero-action trial), ~5× cost.

**Decision:** kept. On complete evidence the honest headline is a tie at the
ceiling with a reliability edge — the interesting comparison lives in the
sparse tier (entry 10), which models the customer who cannot hand over a zone
export or a received copy.

## 10. Sparse tier — where advice stops working

**What/why:** Same 12 cases, same answer keys, same scorer; evidence reduced to
what a typical small sender can actually produce (ticket, ESP pipeline view,
DMARC reports — no zone export, no received-message capture). DNS remains
queryable in the world; only an arm that can ACT can query it. The resource
difference is the intervention under measurement.

**Evidence (baseline):** `runs/baseline-sparse/summary.json`
(→ `results/baseline-sparse/`) — diagnosis stays plausible-looking (micro-F1
0.915) but resolution collapses to **69%** (25/36), and the trap case fooled it
once (c11 t1: modified a healthy configuration). Its fixes fail precisely where
exact values must be OBSERVED rather than inferred (c10: 0/3 resolutions).

**Evidence (agent):** `runs/agent-sparse/summary.json` (→ `results/agent-sparse/`)
— micro-P **1.000**, micro-R 0.983, **micro-F1 0.992**, resolution **100%**
(36/36), $8.95 (~$0.25/case), ~103s/run. One partial trial (c10 t3: missed the
coexisting alignment defect, still resolved). Trap case: 3/3 correct `NONE`
with zero changes. Versus the sparse baseline: **+0.076 F1, +31pp resolution,
six cases flip fail→pass, none flip down** (`docs/comparison-sparse.md`).

**Decision:** final configuration. The sparse tier is the measured-improvement
headline, and it is the honest one: the agent's edge is not reading
comprehension, it is the ability to acquire and verify what the customer could
not provide.

## Final scoreboard

| | Baseline | Agent |
|---|---|---|
| Full evidence — F1 / resolution | 1.000 / 97% | 1.000 / **100%** |
| Sparse evidence — F1 / resolution | 0.915 / **69%** | **0.992 / 100%** |

Removed experiments this changelog documents: the Authentication-Results
evidence leak (entry 4), the self-contradicting "load-bearing" taxonomy clause
(entry 7), and the impossible c07 DMARC report (entry 5) — each found because
a run's failures were read as evidence against the eval first and the models
second.

**Main failure mode & hot take:** see README (§ Main failure mode, § Hot take).

## 11. Bonus: live advisory mode on a real domain

**What/why:** To show the engine transfers beyond fixtures, added `pnpm live
<domain>`: the same diagnostic agent pointed at real public DNS,
diagnosis-only (it cannot and does not modify anything real; fixes become
copy-pasteable recommendations). Every observed DNS answer is logged
(`dns-log.json`) because live DNS is mutable and the log is the evidence of
record.

**Evidence:** `results/live-dovercrest/` — a real run against dovercrest.com
(owner's permission): correctly walked the live SPF chain (1/10 lookups),
discovered the actual `google` DKIM selector by probing 20 candidates, read the
`p=none` DMARC record, returned `NONE` with a staged hardening plan, and
explicitly listed what an outside-in check cannot determine. $0.26, one
command.

**Decision:** kept as a bonus path, excluded from the eval by design — the eval
stays synthetic and reproducible; live mode is the productization proof.
