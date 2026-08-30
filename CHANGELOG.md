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

**Evidence:** `runs/baseline-prereg/summary.json` — _results pending, will be
recorded here verbatim._

**Decision:** _pending._

---

_Agent iterations follow as they happen._
