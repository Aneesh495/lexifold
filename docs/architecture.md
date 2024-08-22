# Architecture

Lexifold runs on localhost with a static HTTP server and browser modules. The studio controls observations and session state. The challenge host closes over an answer and returns a feedback code. Each analysis worker reconstructs its model from pack, rules and feedback. The worker message has no selected answer or challenge seed. A separate Node entry point executes the frozen policy campaign; independent scoring and replay live in separate verification modules.

| View | Editable source | Implementation |
| --- | --- | --- |
| Product boundaries | [DOT](diagrams/01-system.dot) · [SVG](diagrams/01-system.svg) | [Studio](../web/studio.mjs) |
| Human guess lifecycle | [DOT](diagrams/02-guess.dot) · [SVG](diagrams/02-guess.svg) | [Round host](../src/host.mjs) |
| Duplicate scoring | [DOT](diagrams/03-scoring.dot) · [SVG](diagrams/03-scoring.svg) | [Feedback](../src/feedback.mjs) |
| Corpus derivation | [DOT](diagrams/04-corpus.dot) · [SVG](diagrams/04-corpus.svg) | [Pack builder](../tools/prepare-corpus.py) |
| Constraints and posterior | [DOT](diagrams/05-posterior.dot) · [SVG](diagrams/05-posterior.svg) | [Model](../src/model.mjs) |
| Success recurrence | [DOT](diagrams/06-success.dot) · [SVG](diagrams/06-success.svg) | [Exact solver](../src/search.mjs) |
| Minimax and feasibility | [DOT](diagrams/07-minimax.dot) · [SVG](diagrams/07-minimax.svg) | [Exact solver](../src/search.mjs) |
| Worker lifecycle | [DOT](diagrams/08-worker.dot) · [SVG](diagrams/08-worker.svg) | [Worker handler](../web/solver-worker.mjs) |
| Challenge and race | [DOT](diagrams/09-challenge.dot) · [SVG](diagrams/09-challenge.svg) | [Challenge ID](../src/host.mjs) |
| Save and restore | [DOT](diagrams/10-restore.dot) · [SVG](diagrams/10-restore.svg) | [Snapshot replay](../src/snapshot.mjs) |
| Campaign flow | [DOT](diagrams/11-campaign.dot) · [SVG](diagrams/11-campaign.svg) | [Campaign runner](../tools/campaign.mjs) |
| Verifier and explorer | [DOT](diagrams/12-verify.dot) · [SVG](diagrams/12-verify.svg) | [Verifier](../tools/verify.mjs) |

## Assumptions

Guess counts are discrete and include the winning guess. Feedback has one mark per ASCII letter position. Weights count relative mass. Timing uses monotonic wall-clock milliseconds and depends on CPU, browser and cache state. UTC ISO timestamps describe capture and run events. Campaign policies make deterministic choices from canonical sorted inputs. Random user-created challenges use a cryptographic seed; fixtures and races can replay a fixed seed.

The service worker caches the application and pack assets after installation. The origin owns its local snapshot key. Reload rebuilds all masks from the saved transcript. Browser storage can be cleared or restricted, and exports provide a portable backup. The HTTP server binds to loopback. The original interface uses system fonts and a local mark; there are no remote runtime requests.

## Dependencies and original work

| Component | Role | Version and terms |
| --- | --- | --- |
| Node.js | ES modules, HTTP, filesystem, timers, test runner | Node.js 22 or newer; see the [Node.js license](https://github.com/nodejs/node/blob/main/LICENSE) |
| Browser APIs | Worker isolation, persistence, offline cache, keyboard and sound | Chromium exercised; built-in Web APIs |
| Playwright | Real browser checks and screenshots | 1.63.0 from the npm lockfile; Apache-2.0 |
| Python and msgpack | Regenerate packs only | Python 3.11+ and msgpack 1.1.2; PSF and Apache-2.0 |
| Graphviz | Rerender documentation diagrams | Graphviz 16.1.0 used for generation; EPL-1.0 |
| SCOWL and wordfreq | Pack words and weights | Versions and notices in the [corpus registry](corpus.md) |

The feedback kernel, bitset state, legality policies, exact recurrences, heuristic policies, game host, browser interface, evidence orchestration and independent oracle are original to this repository. See the [architectural decisions](adr/index.md) for implementation tradeoffs.
