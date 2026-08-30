# Reproduction guide

Written for a clean environment. Windows, macOS, and Linux all work (developed
on Windows 11; no OS-specific code).

## Prerequisites

- **Node.js 20+** (developed on 24.18) and **pnpm 9+** (`npm i -g pnpm`)
- **Anthropic auth** for the model runs (not needed for the lab smoke test,
  case validation, or the oracle self-test):
  - either an API key: put `ANTHROPIC_API_KEY=sk-ant-api...` in `.env`
  - or a Claude subscription token (`claude setup-token`): put
    `CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat...` in `.env`

## Setup

```bash
git clone <this repo> && cd deliverability-doctor
pnpm install
```

## 1. Prove the lab is real (no tokens, ~5s)

```bash
pnpm lab:smoke
```

Expect six labeled scenarios with genuine verdicts, e.g. `spf-lookup-blowout`
prints `SPF: permerror ... Too many DNS requests`, and `forwarder-trap` prints
SPF softfail with `DMARC: pass`.

## 2. Rebuild and validate the eval cases (no tokens, ~10s)

```bash
pnpm build:cases
```

Expect all 12 cases to print `ok` and the final line
`All 12 cases valid: broken as authored, solvable via reference fix.`
(Keys are only generated if missing, so committed fixtures are stable.)

## 3. Validate the eval harness itself (no tokens, ~5s)

```bash
pnpm eval --arm oracle --run-id oracle-check
```

The oracle replays reference answers through the full pipeline and must score
micro-F1 1.000 and resolved 100% on all 12 cases. If this is not perfect, stop —
the harness is broken, not the arms.

## 4. Run the baseline (one direct prompt, no tools)

```bash
pnpm eval --arm baseline --trials 3 --run-id baseline-repro
```

## 5. Run the agent

```bash
pnpm eval --arm agent --trials 3 --run-id agent-repro
```

## 6. Compare

Each run writes `runs/<run-id>/summary.json` (aggregates + per-case scores) and,
per case/trial: `trajectory.jsonl` (every message and tool call), `score.json`,
and `report.md` (the customer-facing deliverable). Canonical result runs are
copied under `results/`.

## Expected runtime and cost

| Step | Wall time | Cost |
|---|---|---|
| Steps 1–3 (no model) | under 1 min | $0 |
| Baseline, 12 cases × 3 trials | ~15 min | ~$1.7 (claude-sonnet-5) |
| Agent, 12 cases × 3 trials | ~45–90 min | _recorded in results/_ |

Model default is `claude-sonnet-5` (override with `--model`). Both arms always
use the same model; comparing across different models is not a valid comparison.

## Versions

Pinned via `pnpm-lock.yaml`. Load-bearing: `mailauth 5.0.2`,
`@anthropic-ai/claude-agent-sdk 0.3.251`, TypeScript 7, tsx 4.

## Determinism notes

- The lab is fully deterministic (fixed message timestamps, fixture DNS).
- Model outputs are not; that is why runs use 3 trials and paired per-case
  comparison, and why `runs/`-level claims in the README cite specific run ids.
