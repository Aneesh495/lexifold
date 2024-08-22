# ADR 04 · Encode feedback with duplicate-aware trits

## Context

Duplicate letters give different outcomes depending on whether exact-position matches reserve copies before misplaced matches.

## Decision

Reserve exact slots, then consume leftover counts left to right. Store the trits in a little-endian base-three integer. Use a different scorer based on mutable answer slots for verification.

## Consequences

A five-letter code fits in an unsigned byte. Longer profiles use unsigned 16-bit storage. Code comparison and partition lookup are cheap, and scorer reconciliation detects precedence errors. [Implementation](../../src/feedback.mjs)
