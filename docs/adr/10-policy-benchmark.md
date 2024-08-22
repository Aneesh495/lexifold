# ADR 10 · Measure policies on whole trees

## Context

Sampling games can miss rare unsolved branches, and independently calling a decision function on each game obscures shared prefixes.

## Decision

Build each policy tree once and replay every eligible answer. Record the latency of each decision node and exact terminal result per answer. Evaluate the same trace under three weightings.

## Consequences

Reported accuracy has a known denominator. Decision latency is measured per unique tree position; total campaign latency also includes tree and replay overhead. [Implementation](../../tools/campaign.mjs)
