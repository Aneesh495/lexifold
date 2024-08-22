# Formats and limits

## Pack JSON v1

```json
{
  "version": 1,
  "name": "Five-letter example",
  "locale": "en-US",
  "length": 5,
  "guesses": ["allee", "apple", "peels"],
  "answers": [["apple", 6]]
}
```

Only `en-US` and `en-GB` are supported. Guess and answer words are lowercase ASCII and must match the pack length. The importer deduplicates and sorts guesses, requires unique answers drawn from guesses, and requires integer weights between 1 and 100,000,000. Packs may contain up to 30,000 guesses and 12,000 answers. Files are limited to 2 MiB and names to 60 characters.

## Session and challenge v1

Rules contain locale, length, horizon, legality mode (`open`, `hints` or `consistent`) and prior (`uniform` or `frequency`). A challenge exports `version`, `type: "lexifold-challenge"`, canonical pack data and a record carrying the full pack SHA-256, rules, a 128-bit seed in hexadecimal and a 64-bit display identifier. The challenge's derived draw uses 32-bit rejection sampling with a domain-separated SHA-256 input.

An observation row is `{"word":"allee","code":167}`; codes are little-endian base-3 feedback, with the leftmost position least significant. History is in chronological order. A snapshot exports `version`, `type: "lexifold-snapshot"`, pack, profile, session kind, challenge, human history, bot history and the explicit reveal flag. The browser also saves the pack selection source and analysis opt-in in its local record.

Restoration checks both legal candidate consistency and hosted feedback for every saved move. Manual history can certify consistency against the declared pack. It cannot authenticate observations from an external puzzle. Files from a newer schema fail with a visible version error. A shared challenge seed can be inspected to reconstruct its answer by anyone holding the pack.

## Tree and evidence v1

A policy node has `g` for its guess and `b` for unique `[feedbackCode, child]` pairs. `"W"` means the last row was exact. `"L"` requires the budget to have expired. The verifier reconstructs every partition and terminal from the upstream-pack hashes and the source-bound corpus.

A stable answer ID is the dataset key followed by its zero-based sorted answer index. Each run stores the full tree, every answer's replay outcome, the histogram, failure IDs, integer metric components and per-decision latency. Each manifest names the executable source, exact input hashes, environment, run ID and all required files. The progress file is a checkpoint of attempted and completed work. Verification uses the complete manifest as the final commit record. [Evidence reader](../tools/verify.mjs)
