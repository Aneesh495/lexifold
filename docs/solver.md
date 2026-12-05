# Solver specification

A session has legal guesses \(G\), candidate answers \(S \subseteq A \subseteq G\), positive integer answer weights \(w(a)\), a guess budget \(r\) and a rule-derived legal mask \(L \subseteq G\). The posterior is \(w(a)/\sum_{b\in S}w(b)\) on \(S\). Probe guesses can lie in \(G \setminus A\). Every live state's candidate answers remain legal.

## Feedback and legality

Reserve the exact-position copies first. Scan leftover guess slots left to right and consume one unused copy for each misplaced match. A final unmatched slot is absent. The code is \(\sum_i t_i3^i\) with the leftmost letter at \(i=0\) and trits absent=0, elsewhere=1 and exact=2. Only the all-exact code represents a win.

**Open** accepts any dictionary guess. **Revealed hints** preserves exact positions and requires at least the number of confirmed copies of each letter from each earlier row. It permits unused letters to recur and permits a misplaced letter in its earlier slot unless an exact position overrides it. This is Lexifold's explicit implementation of revealed hints as described in COMAP's public contest statement. **Clue consistency** permits any guess that would have produced all previous feedback rows as an answer. [COMAP rule description](https://www.comap.org/component/zoo/?element=71992483-3d3b-47dc-a146-3c901bdea04f&format=raw&item_id=3324&method=download&task=callelement)

The production scorer uses typed arrays for validated ASCII words. A generic Map implementation supports fallback. The independent scorer removes matched answer slots and searches the remaining slots directly. Dense lookups cache 256-answer pages with a bounded LRU; sparse partitions read the kernel directly. [Production scorer](../src/feedback.mjs), [independent scorer](../tools/oracle.mjs)

## Exact recurrences

For guess \(g\), partition \(S\) by its feedback code \(p\). For a nonterminal part \(S_p\), compute \(L_p\) from the same row and policy. Terminal exact feedback completes the game in one move. With zero budget and remaining answers, minimax has value infinity. With a singleton and positive budget, the solution costs one guess.

- **Minimax** takes the minimum over legal actions of one plus the largest nonwinning child's value. The maximum over an empty child set is zero. All guesses attaining the same best worst-case depth are tied.
- **Success** accumulates solved weight and total charged cost. Each guess charges all active weight once. The exact part contributes its full solved weight; each other part contributes its child's solved weight and cost. A zero-budget loss contributes one additional charged guess per unit of mass. Compare solutions by larger solved mass, then smaller charged cost. All guesses tied on both values are retained. ASCII order chooses one action for a concrete tree.

Expected charged guesses is total cost divided by starting mass. Conditional mean uses only solved mass. In the fixture with LIGHT, MIGHT and RIGHT at weights 2, 3 and 7 and two tries, MORAL followed by the matching answer wins 12/12 in exactly two turns. Starting RIGHT and following with MIGHT wins 10/12 with conditional mean 13/10. The success objective selects MORAL. [Search implementation](../src/search.mjs), [independent exhaustive check](../test/search.test.mjs)

## Pruning and exactness

The memo key is candidate mask, remaining budget and active legal mask. The engine instance fixes the prior and objective. A nonwinning outcome has at most \(B=3^n-1\) possible codes, so a relaxed depth \(r\) can finish at most \(C(r)=1+B C(r-1)\) answers with \(C(0)=0\). Minimax prunes against its incumbent when an action's worst branch exceeds the incumbent. The success recurrence sums the heaviest weights that could fit in that capacity. It prunes on a strictly worse attainable win mass, or on cost already above the incumbent for equal attainable mass.

Open-mode actions may share a partition signature only if they have the same exact terminal answer and group the remaining answer IDs identically. Once history is allowed to affect legality, matching answer groups alone cannot justify an alias. Equality pruning preserves equivalent best openers.

All proof scores retain integer numerators. Configured pack, weight and budget maxima keep mass and cost safely below the JavaScript exact-integer limit. Entropy and display percentages use floating point. Search ties use the exact objective. Information gain is a one-split quantity; it can favor a probe with finer feedback even when a candidate answer reduces the expected turns to an actual win. [Exact dynamic programming reference](https://nickpainter.github.io/optimal-wordle/assets/Wordle_Paper_Final.pdf)

## Anytime and full-corpus certificates

An interactive worker emits an immediately playable candidate and safe success bounds, then searches or uses a bounded heuristic. For a fixed opener, solving the highest-weight answer on each nonwinning branch next proves the displayed lower bound when another guess is available. The upper bound is full mass. A certified result collapses the relevant interval. A worker terminated by the user cannot update the page. For a timed run with incomplete search the label reports the time limit.

The offline verifier checks every policy branch, the exact terminal and all legal actions on the path with its separate scorer. On the main corpus the global lower bound relaxes branch capacities after every possible first guess and fills the earliest available slots with the heaviest weights. It also examines the largest branch for each opener to refute a three-turn solution when no second guess can distinguish that branch. A verified concrete tree gives the upper bound. Zero failures proves the success objective reaches probability one. Expected cost and minimax may still have nonzero global gaps. [Certificate generation](../src/tree.mjs), [independent check](../tools/verify.mjs)

## Constrained endgames

The feasibility planner searches for an action whose nonwinning branches each have a constructive solution. If candidates fit within the remaining guesses, trying a candidate preserves that guarantee on every surviving branch. Outside that case it checks legal actions and works hardest branches first. In open or constrained legality an unchanged nonwinning branch cannot gain options by spending a turn, so that action can be dropped. The planner returns a witness, a proved infeasible result, or an unresolved result when a fixed work quota runs out.

Small infeasible or unresolved states can fall back to the bounded exact success recurrence. For the main constrained benchmark, 18 fixed legal openers are built and compared by fewer failed answers, larger weighted solved mass and lower charged cost, with alphabetical ties. Every compared tree is included in the evidence and independently replayed. [Feasibility planner](../src/feasibility.mjs) · [Frozen workload](../tools/workloads.mjs)
