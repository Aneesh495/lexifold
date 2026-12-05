# ADR 05 · Keep separate candidate and legal masks

## Context

A valid guess can probe several candidate branches without being an eligible hidden answer. Revealed hints and full consistency remove different guesses.

## Decision

Represent the live answer set and each rule's allowed guess set separately with bitsets. Apply the rule to earlier legal words and the feedback to earlier candidates.

## Consequences

Open mode keeps static legality, while two constrained modes require a legal-mask cache key. State reconstruction can explain rule and transcript errors independently. [Implementation](../../src/model.mjs)
