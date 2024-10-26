# Benchmarks

The frozen campaign finished 60 policy runs and independently replayed 306,268 answer-policy pairs. That total includes 68 additional opener trees in the constrained profiles. The main workload covers all 2,585 US five-letter answers, three legality modes, two optimization priors and seven baseline policies. Both constrained modes also include the feasibility search. The stress workload covers all 827 UK five-letter answers at integer weight 291 or less, under open legality and both priors. Every trace is also scored under the inverse-frequency distribution. [Full summary and exact counts](../evidence/campaign/summary.json)

## Main corpus, open legality and uniform prior

Charged means count each guess plus one extra for a loss. Timing is in milliseconds per unique policy decision. The input tree visits each unique state path once. P95 uses the stored timing sample at the integer floor of `0.95 × (n-1)` in sorted order. Root scans can dominate elapsed time even when most descendants are singleton decisions.

| Policy | Opener | Solved | Mean | P95 decision | Total elapsed |
| --- | --- | ---: | ---: | ---: | ---: |
| Word frequency | ABOUT | 2,514 | 4.1687 | 0.001 | 16.9 ms |
| Maximum entropy | TARES | 2,563 | 3.6089 | 0.084 | 1,173.2 ms |
| Greedy partitions | TARES | 2,563 | 3.6236 | 0.075 | 900.7 ms |
| Smallest worst branch | SERAI | 2,560 | 3.7513 | 0.069 | 873.6 ms |
| Two-step rollout | RATES | 2,566 | 3.7954 | 0.119 | 957.4 ms |
| Horizon-aware posterior | SERAI | 2,571 | 3.7369 | 0.235 | 1,011.2 ms |
| Horizon guard | SERAI | 2,585 | 3.6460 | 2.588 | 2,205.2 ms |

The entropy tree has the lowest charged mean in the uniform round-robin while leaving 22 answers unsolved. The guard’s extra probe scans close all six-guess failures. Under inverse-frequency evaluation on that same tree, its charged mean is 3.6580. The frequency baseline's inverse-frequency mean is 4.5214.

## Highest coverage by legality and optimization prior

Ties on solved-answer count use lower charged mean evaluated with the stated prior. Histograms count successes at turns one through six. The charged mean includes failed paths.

| Legality | Prior | Policy | Failures | Success histogram | Mean |
| --- | --- | --- | ---: | --- | ---: |
| Open | Uniform | Horizon guard | 0 | 0, 70, 959, 1,373, 182, 1 | 3.6460 |
| Open | Frequency | Horizon guard | 0 | 0, 72, 899, 1,418, 196, 0 | 3.4272 |
| Revealed hints | Uniform | Feasibility search | 5 | 1, 129, 1,051, 1,025, 307, 67 | 3.6689 |
| Revealed hints | Frequency | Feasibility search | 7 | 1, 118, 994, 1,108, 297, 60 | 3.1797 |
| Clue consistency | Uniform | Feasibility search | 5 | 1, 121, 996, 1,097, 302, 63 | 3.6913 |
| Clue consistency | Frequency | Feasibility search | 6 | 1, 119, 966, 1,111, 315, 67 | 3.1547 |

Both prior versions of the UK stress workload solved 827/827 with all six split-based policies. The frequency baseline solved 822/827 with either prior. Exact failure IDs, solved and lost outcomes, integer success/cost totals for all three evaluation distributions, and every decision latency are in the campaign directory. [Raw policy records](../evidence/campaign/runs)

## Main-corpus bounds

For open legality, the success-probability gap at six guesses is zero under both priors. The frequency-optimized guard reaches every answer within five guesses. The independent scope check refutes a three-guess solution for every legal opener, placing the global minimax value in **[4, 5]**.

| Prior | Certified lower mean | Verified all-answer upper mean | Gap at most |
| --- | ---: | ---: | ---: |
| Uniform | 2.9358 | 3.6460 | 0.7103 |
| Frequency | 2.5796 | 3.4272 | 0.8476 |

The exact bounds are ratios in the JSON record; decimals above are rounded for display. The upper trees are feasible constructions. The status of the optimum within each charged-mean interval remains open. Each constrained mode now has a uniform policy within 5/2,585, or 0.194 percentage points, of the best possible six-guess success rate. [Global certificate](../evidence/campaign/root.json), [tiny exhaustive results](../evidence/campaign/tiny.json)

## Frozen experiment protocol

The checked-in workload generator enumerates the complete US corpus per profile and the fixed UK weight slice. It uses no seed. The policies are word frequency, maximum entropy, weighted residual partitions, one-step worst branch, two-step rollout, horizon-aware posterior and horizon guard. The guard keeps the larger-state posterior policy and scans the full legal pool at two turns or through the small-endgame worst-branch rule. The feasibility policy builds 18 trees per constrained profile from a frozen opener pool. It selects fewer failed answers, then larger solved mass, then lower charged cost. All alternatives are independently replayed. Source-defined tie breakers are deterministic.

The acceptance evidence ran on Apple M2 arm64 with eight cores, 16 GiB and Node.js 24.21.0. The campaign generator recorded 143.0 seconds before independent verification. Timing represents that run. The full manifest binds workload, source, input hashes and machine details. [Frozen cases](../tools/workloads.mjs), [policy implementations](../src/policy.mjs), [run manifest](../evidence/campaign/manifest.json)
