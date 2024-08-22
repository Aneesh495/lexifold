# Walkthroughs

## Play a duplicate-letter round

Import the example pack in the [format reference](formats.md). Submit ALLEE, then APPLE. The first feedback reads Exact, Elsewhere, Absent, Absent, Exact. The second turn wins. Review turn one through its answer count. The keyboard Enter key submits a guess, and the optional sound control plays one tone per mark. [Scorer](../src/feedback.mjs), [browser journey](../tools/ui-test.mjs)

## Compare a probe against an exact policy

Start **Observe**, set the source to **Lab sampler** and prior to **Word frequency**. Record ALLEE with marks 2,1,0,0,2 and BELLE with marks 0,0,0,2,2. Four answers remain with total weight 15. Entropy prefers ANGLE. The exact policy selects APPLE and charges 27/15 guesses while solving 15/15 mass. Run `make demo` for the complete inputs, PEELS branch evaluation and exact scores. [Integrated demo](../tools/demo.mjs)

## Race and hand off a challenge

In **Play**, open **Challenge files** and export the challenge. Import it in a fresh browser profile, select **Race**, and check the displayed challenge ID. Finish the round or continue the bot lane after your last guess. The bot and human histories use the same host feedback function and separate candidate records. Export a snapshot to resume both histories. [Challenge derivation](../src/host.mjs), [snapshot replay](../src/snapshot.mjs)

## Recover from contradictory feedback

In the observer demo, submit ALLEE a second time with every mark absent. The conflicting turns and nearby patterns appear and the original candidate state remains. Correct the mark pattern or select **Undo observation**, then reload to check the saved transcript. If a snapshot from an external source fails to replay, keep the original file and import a valid earlier snapshot or start a new observer session. [Contradiction search](../src/model.mjs), [recovery guide](runbook.md)

## Inspect a proof

Run `make inspect-tree` to print the lab proof's first guess and available feedback codes. Pass `ARGS="tiny 2"` only if feedback code 2 occurs at the displayed node, or choose any displayed code. The browser explorer accepts the same feedback paths and reports the number of answers at each node. Run `make exhaustive-replay` for independent terminal and partition checks. [Tree reader](../tools/inspect-tree.mjs), [proof viewer](../web/explorer.mjs)
