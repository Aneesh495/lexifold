# Release evidence

Lexifold v0.1.0 is a local release with runnable source, full campaign results, browser captures and reproducible commands.

| Requirement | Status | Evidence |
| --- | --- | --- |
| Duplicate scoring, invalid feedback, dimensions, hints traps and forged history | Passed | [Unit checks](../test/rules.test.mjs), [independent tiny enumeration](../test/search.test.mjs), [acceptance log](../evidence/acceptance.log) |
| At least 2,000 five-letter answers and a zero-failure six-guess profile | Passed | Two open-legality policies solve all 2,585 US answers. [Benchmark](benchmark.md), [campaign summary](../evidence/campaign/summary.json) |
| Exact small-corpus optima and a quantified global gap on the main corpus | Passed | 18 independently exhaustive cases with ties; checked root bounds for all 6,421 legal guesses. [Tiny cases](../evidence/campaign/tiny.json), [global certificate](../evidence/campaign/root.json) |
| Four or more baselines, altered priors and distribution, deterministic replay | Passed | Seven policies, 56 completed runs, 120,148 answer-policy replays. [Campaign manifest](../evidence/campaign/manifest.json), [base and stress metrics](benchmark.md) |
| Browser operation, keyboard and audio, held cancellation, invalid input, resize and reload | Passed | Six Chromium journeys, including mobile offline reload and profile change. [Browser run](../evidence/browser/browser.json), [desktop capture](../evidence/browser/studio-desktop.png), [mobile capture](../evidence/browser/studio-mobile.png) |
| Proof viewer, original design, source rights, domain and documentation commands | Passed | [Pack rights](../data/RIGHTS.md), [viewer](../web/explorer.mjs), [12 ADRs and 12 diagrams](architecture.md), [Make targets](../Makefile) |
| Semantic negative controls and corruption coverage | Passed | Eight recorded rejections, including forged exact cost, altered feedback, an omitted failure and a substituted replay. [Control record](../evidence/negative-controls.json) |
| Integrated multiplicity demonstration | Passed | Four survivors after two observations. PEELS charges 35/15 and exact APPLE charges 27/15 with the same success mass. [Saved input and output](../evidence/demo.json) |
| Zero failures in the constrained profiles | Failed | Best revealed-hints policy leaves 16 failures; best consistency policy leaves 18. This was measured separately from the passed open-profile criterion. [Exact counts](benchmark.md) |
| Hosted parity, hosted CI results and publication milestones | Unverified | The tagged release and archive are local. A GitHub workflow is included. [Local release workflow](runbook.md) |
| Brief's repository size and history targets | Failed | The requested source-size and commit-count thresholds remain open. |

[Runbook](runbook.md) · [Mathematical scope](solver.md)
