## baseline (baseline-sparse) vs agent (agent-sparse) — model claude-sonnet-5, 3 trials/case

| Case | baseline F1 | agent F1 | ΔF1 | baseline resolved | agent resolved | Flip |
|---|---|---|---|---|---|---|
| c01-selector-typo | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c02-spf-blowout | 0.67 | 1.00 | +0.33 | 1/3 | 3/3 | ⬆ fail→pass |
| c03-esp-alignment | 1.00 | 1.00 | +0.00 | 2/3 | 3/3 | ⬆ fail→pass |
| c04-double-spf | 0.67 | 1.00 | +0.33 | 1/3 | 3/3 | ⬆ fail→pass |
| c05-stale-dkim-key | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c06-p-none-spoofing | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c07-no-dmarc-newsletter | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c08-footer-middleware | 1.00 | 1.00 | +0.00 | 3/3 | 3/3 | — |
| c09-spf-syntax | 0.83 | 1.00 | +0.17 | 3/3 | 3/3 | — |
| c10-esp-migration | 1.00 | 0.89 | -0.11 | 0/3 | 3/3 | ⬆ fail→pass |
| c11-forwarder-trap | 0.67 | 1.00 | +0.33 | 2/3 | 3/3 | ⬆ fail→pass |
| c12-agency-pileup | 1.00 | 1.00 | +0.00 | 1/3 | 3/3 | ⬆ fail→pass |

| Metric | baseline | agent | Change |
|---|---|---|---|
| Defect micro-F1 | 0.915 | 0.992 | +0.076 |
| micro-precision | 0.931 | 1.000 | +0.069 |
| micro-recall | 0.900 | 0.983 | +0.083 |
| Resolution rate | 69% | 100% | 31pp |
| Cost per run | $0.035 | $0.248 | — |
| Wall time per run | 31s | 103s | — |

**Resolution flips (all-trials basis): 6 fail→pass, 0 pass→fail, 6 unchanged.**
