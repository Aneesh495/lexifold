# Corpus and rights

The five-letter US benchmark uses all 2,585 eligible answers and all 6,421 legal guesses produced by the declared data rules. The five-letter UK pack has 2,571 eligible answers and 6,397 guesses. Neither source is an answer service. The challenge host samples the eligible pack uniformly.

## Source registry

| Source | Pinned input | Role |
| --- | --- | --- |
| [SCOWL 2020.12.07](https://github.com/en-wl/wordlist/releases/tag/rel-2020.12.07) | [Release tarball carried by Debian](https://deb.debian.org/debian/pool/main/s/scowl/scowl_2020.12.07.orig.tar.gz) | US and UK dictionaries, guess eligibility |
| [wordfreq 3.1.1](https://pypi.org/project/wordfreq/3.1.1/) | Wheel with SHA-256 `4b1c6ecffc6198be3396d5cf871c4423ca71c907c231348d352dd54d62b97473` | Independent frequency evidence and answer eligibility |
| [Lab sampler](../src/pack.mjs) | Versioned with source | Twelve hand-chosen answers and 24 guesses for exact proofs |
| [SCOWL and wordfreq notices](../data/RIGHTS.md) | Included in the data directory | Redistribution and upstream attribution |

The SCOWL archive SHA-256 is `5587667caa20c4891390c2d42dbb4d5c4c3f41bee77af1457ece3ba23fb859cc`. Exact emitted hashes and denominators for all twelve packs are in the [corpus manifest](../data/manifest.json).

## Cleaning and weighting

1. Read SCOWL's `english-words` and the dialect's `american-words` or `british-words` lists through level 70. Treat each word at its earliest level.
2. Use only exact lowercase ASCII words. Exclude spaces, apostrophes, punctuation, diacritics and proper-noun lists. Split by length and sort lexicographically.
3. For possible answers, intersect level 60 guesses with wordfreq's large English list through centibel index 600. The filter is applied to all lengths and both locales.
4. Convert each retained wordfreq bucket `i` to the positive integer `max(1, roundEven(10^8 × 10^(-i/100)))`. The conversion uses decimal arithmetic with 28 digits.
5. The uniform solver prior assigns mass one. The frequency prior uses those frozen weights. The stress evaluation weights each answer by `max(1, round(10^6 / weight))`.

wordfreq measures common usage across its source corpora. Those rates can favor inflections, dialects and frequent words and can underrepresent words used in a particular puzzle. These packs can contain sensitive vocabulary or words some players find obscure. Custom packs let users define their own eligible answers.

## Regenerate

Use Python 3.11 or newer and `uv`; the inline requirements pin msgpack to 1.1.2. Download only the linked archives to a scratch directory as `scowl-debian.tar.gz` and `wordfreq.whl`. The generator verifies both hashes before opening them. Preserve the release notices when distributing the derived packs.

```sh
uv run --script tools/prepare-corpus.py /path/to/inputs /path/to/regenerated-data
diff -r -x RIGHTS.md -x wordfreq-NOTICE.md data /path/to/regenerated-data
```
