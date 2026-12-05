# Benchmarks

The frozen campaign finished 56 runs and replayed 120,148 answer-policy pairs. The main workload covers all 2,585 US five-letter answers, three legality modes, two optimization priors and seven policies. The stress workload covers all 827 UK five-letter answers at integer weight 291 or less, under open legality and both priors. Every trace is also scored under the inverse-frequency distribution. [Full summary and exact counts](../evidence/campaign/summary.json)

## Main corpus, open legality and uniform prior

Charged means count each guess plus one extra for a loss. Timing is in milliseconds per unique policy decision. The input tree visits each unique state path once. The median and P95 use the stored timing samples, with P95 at the integer floor of `0.95 × (n-1)` in sorted order. Root scans can dominate elapsed time even when most descendants are singleton decisions.

| Policy | Opener | Solved | Mean | P95 decision | Total elapsed |
| --- | --- | ---: | ---: | ---: | ---: |
| Word frequency | ABOUT | 2,514 | 4.1687 | 0.001 | 17.6 ms |
| Maximum entropy | TARES | 2,563 | 3.6089 | 0.069 | 855.7 ms |
| Greedy partitions | TARES | 2,563 | 3.6236 | 0.076 | 903.4 ms |
| Smallest worst branch | SERAI | 2,560 | 3.7513 | 0.070 | 873.3 ms |
| Two-step rollout | RATES | 2,566 | 3.7954 | 0.132 | 1,052.2 ms |
| Horizon-aware posterior | SERAI | 2,571 | 3.7369 | 0.213 | 978.1 ms |
| Horizon guard | SERAI | 2,585 | 3.6460 | 2.319 | 2,020.0 ms |

The entropy tree has the lowest charged mean in the uniform round-robin while leaving 22 answers unsolved. The guard’s extra probe scans increase P95 and close all six-guess failures. Under inverse-frequency evaluation on that same tree, its charged mean is 3.6580. The frequency baseline's inverse-frequency mean is 4.5214.

## Highest coverage by legality and optimization prior

Ties on solved-answer count use lower charged mean evaluated with the stated prior. Histograms count successes at turns one through six. The charged mean includes failed paths.

| Legality | Prior | Policy | Failures | Success histogram | Mean |
| --- | --- | --- | ---: | --- | ---: |
| Open | Uniform | Horizon guard | 0 | 0, 70, 959, 1,373, 182, 1 | 3.6460 |
| Open | Frequency | Horizon guard | 0 | 0, 72, 899, 1,418, 196, 0 | 3.4272 |
| Revealed hints | Uniform | Two-step rollout | 16 | 1, 122, 909, 1,188, 295, 54 | 3.7273 |
| Revealed hints | Frequency | Maximum entropy | 21 | 0, 146, 1,028, 1,057, 278, 55 | 3.1227 |
| Clue consistency | Uniform | Two-step rollout | 18 | 0, 122, 1,036, 1,130, 237, 42 | 3.6499 |
| Clue consistency | Frequency | Two-step rollout | 21 | 0, 123, 985, 1,137, 267, 52 | 3.4074 |

Both prior versions of the UK stress workload solved 827/827 with all six split-based policies. The frequency baseline solved 822/827 with either prior. Exact failure IDs, solved and lost outcomes, integer success/cost totals for all three evaluation distributions, and every decision latency are in the campaign directory. [Raw policy records](../evidence/campaign/runs)

## Main-corpus bounds

For open legality, the success-probability gap at six guesses is zero under both priors. The frequency-optimized guard reaches every answer within five guesses. The independent scope check refutes a three-guess solution for every legal opener, placing the global minimax value in **[4, 5]**.

| Prior | Certified lower mean | Verified all-answer upper mean | Gap at most |
| --- | ---: | ---: | ---: |
| Uniform | 2.9358 | 3.6460 | 0.7103 |
| Frequency | 2.5796 | 3.4272 | 0.8476 |

The exact bounds are ratios in the JSON record; decimals above are rounded for display. The upper trees are feasible constructions. The status of the optimum within each charged-mean interval remains open. [Global certificate](../evidence/campaign/root.json), [tiny exhaustive results](../evidence/campaign/tiny.json)

## Frozen experiment protocol

The checked-in workload generator enumerates the complete US corpus per profile and the fixed UK weight slice. It uses no seed. The policies are word frequency, maximum entropy, weighted residual partitions, one-step worst branch, two-step rollout, horizon-aware posterior and horizon guard. The guard keeps the larger-state posterior policy and scans the full legal pool at two turns or through the small-endgame worst-branch rule. Source-defined tie breakers are deterministic.

The acceptance evidence ran on Apple M2 arm64 with eight cores, 16 GiB and Node.js 24.21.0. The campaign generator recorded 58.7 seconds before independent verification. Timing represents that run. The full manifest binds workload, source, input hashes and machine details. [Frozen cases](../tools/workloads.mjs), [policy implementations](../src/policy.mjs), [run manifest](../evidence/campaign/manifest.json)
