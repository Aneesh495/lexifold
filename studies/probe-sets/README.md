# Finite probe-set mathematics

This standalone Lexifold study investigates **nonadaptive**, fixed collections of
probes in bounded fictional word puzzles. It does not play an online game,
estimate user behavior, or claim that a minimum identifying collection is an
optimal adaptive solving policy. No outside datasets or dependencies are used.

Given a finite list of answer words and a finite list of probes, each probe
separates a pair of answers iff its duplicate-aware feedback codes differ.
A collection is identifying exactly when the union of these pair masks covers
all unordered answer pairs. The native JS solver enumerates cardinalities in
order, uses a suffix-union impossibility bound, and preserves explicit unknown
when the work budget is spent. It returns a lexicographically first optimum
or an explicit pair no available probe separates.

The family engine counts **all minimum-cardinality** collections and exact
per-probe incidences without storing the complete family. The independent
memoized include/exclude suffix-count index supports zero-based rank/unrank
using canonical lexicographic order. The detached verifier instead uses a
literal duplicate-aware scorer and direct subset enumeration; it checks every
smaller cardinality and all optimum collections, and returns unknown rather
than accepting an incomplete proof. These are deliberately bounded integer
algorithms (1–16 answers, 0–20 probes, words of 3–8 lowercase ASCII letters,
work budget 0–1,000,000). A family can be exponentially large; the explicit
budget is part of the result contract.

A robust identifying collection protects against **missing feedback rows**.
If up to `k` whole rows may be erased, every answer pair must differ on at
least `k+1` selected probes. Necessity follows by deleting every distinguishing
row of a poorly separated pair; sufficiency follows because at least one
distinction survives. The minimum search applies a remaining-support bound
for every pair. The detached verifier independently reconstructs literal
feedback and enumerates smaller collections, instead of trusting that bound.
It never certifies a partial search. Erasure count is bounded to 0–3. This is
a finite local puzzle-design experiment, not correction of wrong feedback or
optimization of an external challenge.

On a 16-answer, 20-probe synthetic fixture checked by the independent tests,
the exact minimum grows from 2 to 3, 4 and 5 as the erasure allowance grows
from zero through three. No general linear-growth claim is implied; an
impossible pair can also be witnessed when available probes distinguish it
fewer than the required number of times.

## Run offline

From the extracted standalone source archive:

```sh
node --test test/probe-study.test.mjs test/probe-study-certificate.test.mjs test/robust-probe-study.test.mjs test/robust-probe-certificate.test.mjs test/robust-probe-cli.test.mjs test/robust-probe-replay.test.mjs
node studies/probe-sets/cli.mjs minimum '{"answers":["aaa","aab","aac"],"probes":["aaa","aab","aac"]}'
node studies/probe-sets/cli.mjs family '{"answers":["aaa","aab","aac"],"probes":["aaa","aab","aac"]}'
node studies/probe-sets/cli.mjs at '{"answers":["aaa","aab","aac"],"probes":["aaa","aab","aac"]}' 0
node studies/probe-sets/cli.mjs certificate '{"answers":["aaa","aab","aac"],"probes":["aaa","aab","aac"]}'
node studies/probe-sets/cli.mjs robust-minimum '{"answers":["aaa","bbb"],"probes":["aaa","aba","bbb"]}' 1
node studies/probe-sets/cli.mjs robust-certificate '{"answers":["aaa","bbb"],"probes":["aaa","aba","bbb"]}' 1
```

The `rank` command accepts a third JSON argument containing the selected probes.
The `verify` and `robust-verify` commands take the respective certificate object itself as JSON.
The two robust producer commands take an explicit third argument (erased rows 0–3).
The `robust-replay` command takes a robust minimum certificate and a JSON array of
observed `[probe, feedbackCode]` pairs. Leftmost feedback occupies the least
significant base-three digit (0 absent, 1 misplaced, 2 exact). For example, a
certificate with selected probes `aaa` and `aba` and one permitted erasure can
replay `[["aaa",26]]` to identify the fictional answer `aaa`. The verifier must
first establish the certificate. Duplicate or undeclared rows are invalid;
exceeding the certified erasure limit is unknown; valid but inconsistent
observations report contradiction, not a fabricated answer. Put
`--budget N` before a command for a tighter bound. Exit 0 denotes a completed
result (including a verified collision); exit 3 denotes bounded unknown; exit 2
denotes malformed input or a rejected certificate. The JSON result always
distinguishes the states. The verifier requires canonical input order and
rejects altered witness, count, marginal or unknown schema fields.

The deterministic source-only USTAR archive is built with
`node studies/probe-sets/package.mjs OUTPUT.tar`. It contains the exact native
solver, independent replay, fixture tests, this document, and the existing
literal scorer. No browser, web service, adaptive policy, or external dataset
is packaged.
