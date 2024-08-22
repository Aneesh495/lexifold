# ADR 12 · Bind an archive to source and evidence revisions

## Context

The shipped archive must reproduce the measured implementation and contain inspectable evidence.

## Decision

Record executable file hashes and frozen data hashes, build in a clean checkout, and verify the final campaign again when packaging. Use Git archive and record the archive digest separately.

## Consequences

The release source retains a portable fingerprint even when the outer archive has no Git object store. New documentation can be committed without invalidating measured implementation hashes. [Implementation](../../tools/release.mjs)
