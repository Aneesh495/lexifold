# /// script
# requires-python = ">=3.11"
# dependencies = ["msgpack==1.1.2"]
# ///
"""Derive the committed packs from two hash-locked archives."""
import argparse
from decimal import Decimal, ROUND_HALF_EVEN, localcontext
import gzip
import hashlib
import json
from pathlib import Path
import re
import tarfile
from zipfile import ZipFile

import msgpack

INPUTS = {
    "scowl-debian.tar.gz": "5587667caa20c4891390c2d42dbb4d5c4c3f41bee77af1457ece3ba23fb859cc",
    "wordfreq.whl": "4b1c6ecffc6198be3396d5cf871c4423ca71c907c231348d352dd54d62b97473",
}
RELEASE = "scowl-2020.12.07"
WORD = re.compile(r"[a-z]{3,8}")


def sha(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def scowl(archive, dialect):
    levels = {}
    for member in archive.getmembers():
        name = member.name.removeprefix(f"{RELEASE}/final/")
        match = re.fullmatch(rf"(english|{dialect})-words\.(\d+)", name)
        if match is None or int(match[2]) > 70:
            continue
        for entry in archive.extractfile(member).read().decode("latin-1").splitlines():
            if WORD.fullmatch(entry):
                levels[entry] = min(levels.get(entry, 70), int(match[2]))
    return levels


def frequencies(archive):
    data = archive.read("wordfreq/data/large_en.msgpack.gz")
    header, *buckets = msgpack.unpackb(gzip.decompress(data), raw=False)
    if header != {"format": "cB", "version": 1}:
        raise ValueError("unknown frequency format")
    with localcontext() as ctx:
        ctx.prec = 28
        scale = Decimal(100000000)
        out = {}
        for i, bucket in enumerate(buckets):
            weight = max(1, int((scale * Decimal(10) ** (-Decimal(i) / 100))
                                .to_integral_value(rounding=ROUND_HALF_EVEN)))
            for word in bucket:
                if WORD.fullmatch(word):
                    out[word] = (i, weight)
        return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    for name, expected in INPUTS.items():
        if sha(args.inputs / name) != expected:
            raise SystemExit(f"input hash mismatch: {name}")
    args.output.mkdir(parents=True, exist_ok=True)
    inventory = {"version": 1, "inputs": INPUTS, "profiles": {}}
    with tarfile.open(args.inputs / "scowl-debian.tar.gz") as archive, ZipFile(args.inputs / "wordfreq.whl") as wf:
        (args.output / "SCOWL-Copyright.txt").write_bytes(archive.extractfile(f"{RELEASE}/Copyright").read())
        frequency = frequencies(wf)
        for locale, dialect in [("en-US", "american"), ("en-GB", "british")]:
            entries = scowl(archive, dialect)
            for length in range(3, 9):
                guesses = sorted(word for word in entries if len(word) == length)
                answers = [[word, frequency[word][1]] for word in guesses
                           if entries[word] <= 60 and word in frequency and frequency[word][0] <= 600]
                pack = {"version": 1, "name": f"{locale} lexicon", "locale": locale,
                        "length": length, "guesses": guesses, "answers": answers}
                path = args.output / f"{locale}-{length}.json"
                path.write_text(json.dumps(pack, separators=(",", ":")) + "\n", encoding="utf-8")
                inventory["profiles"][path.name] = {
                    "guesses": len(guesses), "answers": len(answers), "sha256": sha(path),
                }
                print(f"{path.name}: {len(guesses)} guesses, {len(answers)} eligible answers")
    (args.output / "manifest.json").write_text(json.dumps(inventory, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
