# ADR 03 · Separate membership and frequency sources

## Context

A spelling list and a frequency file answer different questions. Reusing a game's private answer list would couple evaluation to that game.

## Decision

Use SCOWL for dialect membership and legal guesses. Cross-reference common SCOWL tiers with wordfreq buckets for eligible answers. Freeze the exact corpus rules and raw source digests.

## Consequences

Regeneration has no inputs derived from campaign performance. Frequency weights remain an empirical approximation of written and spoken usage and share the associated data terms. [Implementation](../corpus.md)
