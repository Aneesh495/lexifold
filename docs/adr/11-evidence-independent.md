# ADR 11 · Verify with a separate oracle and workload plan

## Context

Ordinary manifest hashes can be recomputed after a false claim. Generation and checking need different observation paths.

## Decision

Recompute trees from an independently implemented scorer and rule checker. Reconstruct frozen case coverage, objective totals, global bounds and terminal outcomes. Run semantic controls with recomputed hashes.

## Consequences

A forged score, edge, replay or failure rollup can pass the checksum layer and still fail verification. Environment timing is recorded and checked for basic consistency rather than reproduced byte for byte. [Implementation](../../tools/verify.mjs)
