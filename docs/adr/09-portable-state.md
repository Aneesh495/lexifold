# ADR 09 · Replay portable saves

## Context

A snapshot can be edited, cut off, or transferred between pack versions. Derived masks stored verbatim would be easy to forge and difficult to migrate.

## Decision

Save canonical rules, pack, challenge seed and row observations. Recompute all state on read and authenticate hosted feedback against the reproduced challenge. Replace the one local-storage value after successful validation.

## Consequences

The app can recover state on reload and reject mismatched records. Clear version checks allow a future migration to introduce conversion without accepting ambiguous formats. [Implementation](../../src/snapshot.mjs)
