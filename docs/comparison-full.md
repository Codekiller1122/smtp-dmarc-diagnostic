## baseline (baseline-v4) vs agent (agent-v2) — model claude-sonnet-5, 3 trials/case

| Case | baseline F1 | agent F1 | ΔF1 | baseline resolved | agent resolved | Flip |
|---|---|---|---|---|---|---|
| c01-selector-typo | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c02-spf-blowout | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c03-esp-alignment | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c04-double-spf | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c05-stale-dkim-key | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c06-p-none-spoofing | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c07-no-dmarc-newsletter | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c08-footer-middleware | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c09-spf-syntax | 1.00 | 1.00 | +0.00 | 2/3 | 3/3 | ⬆ fail→pass |
| c10-esp-migration | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c11-forwarder-trap | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c12-agency-pileup | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |

| Metric | baseline | agent | Change |
|---|---|---|---|
| Defect micro-F1 | 1.000 | 1.000 | +0.000 |
| micro-precision | 1.000 | 1.000 | +0.000 |
| micro-recall | 1.000 | 1.000 | +0.000 |
| Resolution rate | 97% | 100% | 3pp |
| Cost per run | $0.041 | $0.211 | — |
| Wall time per run | 34s | 94s | — |

**Resolution flips (all-trials basis): 1 fail→pass, 0 pass→fail, 11 unchanged.**
