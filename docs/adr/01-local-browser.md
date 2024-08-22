# ADR 01 · Serve the studio locally

## Context

The product needs a playable UI and an offline reproduction path on the same checkout.

## Decision

Use ES modules and a loopback-only Node HTTP server. Cache a finite set of app and dictionary assets in a service worker after the first online load.

## Consequences

Local inference needs no network service, and the cache remains scoped to the selected origin. Core tests can start the same endpoint as a user. A separate hosted deployment would need HTTPS and assets served at the expected paths. [Implementation](../../web/sw.mjs)
