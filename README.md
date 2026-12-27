# Lexifold

Lexifold is a local word deduction studio for playing a hidden-answer challenge, entering observations from another puzzle, stepping through a solver, or racing it on the same challenge. The studio includes a separate exact decision-tree solver and a viewer for independently replayed policies.

```sh
make bootstrap
make start
```

Open <http://127.0.0.1:4173>. Node.js 22 or newer and Make are sufficient for the application and core checks. After the first successful browser load, the app and all twelve built-in packs remain available offline at that origin.

[Play on GitHub Pages](https://aneesh495.github.io/lexifold/) · [GitHub releases](https://github.com/Aneesh495/lexifold/releases)

## Studio

- **Play** enters a word with the keyboard. Select **Analyze** to show suggestions. Select a turn’s answer count to review its feedback branches.
- **Observe** records a word and one mark per letter. Each mark button cycles through Absent, Elsewhere and Exact. Contradictions leave the current transcript intact and show the conflicting turns.
- **Solver** makes one move at a time. **Race** gives the human and bot separate lanes and a common challenge ID.
- **New session** selects 3 to 8 letters, 1 to 12 guesses, US or UK English, legality and prior. **Challenge files** imports a custom pack and exports packs, challenges and replayable snapshots.
- **Proof explorer** steps through actual feedback branches in the released policy evidence. Read the [walkthroughs](docs/walkthroughs.md) for reproducible fixtures.

The [offline finite puzzle-design lab](studies/probe-sets/README.md) also supports fixed probe collections that remain identifying after missing observations, with independently replayable minimum certificates.

## Verification

| Command | Action |
| --- | --- |
| `make test` | Run rules, snapshot and exact solver tests |
| `make score-oracle` | Compare both scoring implementations with the independent scorer |
| `make demo` | Save the two-observation exact vs. probe example in `runs/demo.json` |
| `make solve ARGS="tiny success open frequency"` | Search a pack with bounds and optimal ties when proven |
| `make inspect-tree` | Print the root action and reachable feedback codes from the small proof |
| `make exhaustive-replay` | Independently replay and verify the included full campaign |
| `make acceptance RUN=runs/fresh-full` | Generate and verify a new full campaign |
| `make docs` | Check documentation and rendered diagrams |
| `make build` | Write the offline-capable static site to `dist/` |
| `make release` | Verify and package a committed release |
| `npm ci && npx playwright install chromium && make ui-test` | Run the real browser journeys |

See the [release status](docs/status.md), [benchmark analysis](docs/benchmark.md), [corpus and rights](docs/corpus.md), [mathematical specification](docs/solver.md), [architecture](docs/architecture.md), [format reference](docs/formats.md) and [recovery runbook](docs/runbook.md).
