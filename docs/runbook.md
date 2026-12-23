# Reproduction and recovery

## Basic operation

```sh
make doctor
make build
make start
```

Use another port with `make start PORT=4174` if needed. For a static build on localhost use `LEXIFOLD_SITE=dist make start`. The browser captures Chromium behavior. Other browser families have not been qualified by the supplied release campaign.

## Replay and full campaign

```sh
make verify
make acceptance RUN=runs/full-fresh
node tools/campaign.mjs smoke runs/smoke
make negative-controls
node tools/export-proof.mjs runs/full-fresh runs/proof-preview
```

Inputs are bundled and require no network for the mathematical checks. The full campaign has deterministic draws and no random seed. Use an unused destination for each run. Preserve a stopped run's `progress.json` and raw output; a manifest is written only after the campaign steps complete. A new destination gives a complete run without blending attempts.

If verification reports a source or input identity mismatch, inspect `manifest.json` and compare the listed source path hashes or corpus hashes against a clean checkout. Run a fresh acceptance campaign if source changed. If a semantic control unexpectedly passes or rejects for a checksum reason, preserve its emitted log and check the independently reconstructed result before packaging a release.

## GitHub Pages

The Pages workflow builds the same app for the repository subpath. Static navigation, workers, built-in packs and offline storage use that subpath. The hosted verification workflow independently replays the committed evidence before marking the exact commit green.

To test a subpath build locally, run `make build` followed by `LEXIFOLD_SITE=dist LEXIFOLD_MOUNT=/lexifold make start`, then open <http://127.0.0.1:4173/lexifold/>. The browser suite accepts `LEXIFOLD_UI_BUILD=1` for this local route or `LEXIFOLD_UI_PUBLIC_URL` for the live deployment.

## Browser checks

```sh
npm ci
npx playwright install chromium
make ui-test
```

To use installed Chrome, run `LEXIFOLD_CHROMIUM_CHANNEL=chrome make ui-test`. The browser script creates a separate temporary localhost server. It writes captures and a run record under its selected output path. Browser cache state is isolated by journey. The offline check installs the service worker online, switches to offline mode and starts a different locale and word length.

If worker loading fails, retry **Analyze**. A cancelled worker is replaced on retry. If the browser cannot save storage, export the current session. The service-worker cache and local snapshots belong to the chosen localhost origin. For obsolete assets, an online reload lets the network-first worker refresh them.

## Package

From a clean checkout containing matched campaign, browser and documentation evidence, run `make release`. The packager checks artifacts and verifies the mathematical bundle before writing a Git archive and SHA-256 record. A new version can use a new Git tag with its own raw evidence. The local archive can be unpacked and served independently.

For a fresh release candidate, download and extract the exact revision's browser-evidence
artifact and run `node tools/release.mjs --evidence /path/to/extracted-artifact` from a
clean checkout of that revision. This binds the campaign, browser checks, screenshots,
and regenerated proof to the same run before packaging. The packager preserves committed source but replaces the archived campaign, browser captures,
proof and summary with the verified evidence. It stores `evidence/candidate-binding.json`
whose digest is in the release record. Historical demonstration and control logs remain
source snapshots, not part of the fresh bound receipt. Run `make verify` after extracting
the standalone archive to independently replay the included campaign. Keep the original
hosted artifact for provenance.
The external-evidence command requires the system `tar` tool. This staging command creates neither a tag nor a GitHub release.

Disk accounting is available via `make doctor`. Set `LEXIFOLD_SCRATCH` to an attributable scratch root when reproducing data or using a separate clean checkout. Normal runtime has a 24 MiB feedback-page budget and bounded import, search, state-cache and tree sizes. [Build tooling](../tools/build.mjs), [doctor](../tools/doctor.mjs), [release tooling](../tools/release.mjs)
