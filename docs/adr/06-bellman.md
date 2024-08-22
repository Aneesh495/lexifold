# ADR 06 · Use separate Bellman objectives

## Context

Worst-case feasibility and prior-weighted success can prefer different actions. Conditional mean can reward sacrificing lower-weight answers.

## Decision

Implement independent minimax and success recurrences. Compare success trees by solved mass, then charged total cost. Include one extra charged guess for losses and retain all value ties.

## Consequences

Results have stable integer numerators and specific objective scope. Different prior weights can legitimately change expected-cost ties even with the same feasible horizon. [Implementation](../../src/search.mjs)
