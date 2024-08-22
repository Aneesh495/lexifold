# ADR 08 · Publish safe anytime ranges

## Context

A large custom pack can take longer than the user wants to wait, and a plausible opener can look like an exact claim.

## Decision

Show a valid preliminary candidate with conservative bounds. Continue with heuristic ranking and perform exact search when the live scope is small. Terminate a worker on cancellation and bind callbacks to its identity.

## Consequences

Users can continue a round quickly and see whether the search was exact, heuristic or budget-limited. Offline exhaustive results use separate commands. [Implementation](../../src/policy.mjs)
