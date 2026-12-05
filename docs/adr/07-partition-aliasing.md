# ADR 07 · Restrict partition equivalence to open legality

## Context

Two guesses can yield identical groups of possible answers while creating different choices in subsequent hints-constrained states.

## Decision

Alias actions only in open mode, with a key for the solved candidate and a canonical list of nonwinning answer groups. Preserve every action as a root contender even if its score is reused.

## Consequences

This saves exact search work on small branches. Constrained search keeps its own state transitions and refuses any assumption about equal future legal choices. [Implementation](../../src/search.mjs)
