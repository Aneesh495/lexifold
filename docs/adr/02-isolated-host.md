# ADR 02 · Keep the selected answer inside the game host

## Context

The solver, observer and race lanes should have equal clue access. A solver coupled to a daily answer source would invalidate the benchmark.

## Decision

Close over the word in the host. Expose a deterministic feedback method and verify saved hosted transcripts by scoring them again. Send only pack, profile and history to analysis workers.

## Consequences

Shared challenge seeds can reproduce a word intentionally. The isolation boundary controls normal behavior and message data flow. Developer tools control the local machine and can inspect it. [Implementation](../../src/host.mjs)
