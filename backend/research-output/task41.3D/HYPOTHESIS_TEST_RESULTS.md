# Hypothesis test results

The scenario is the unit. Each repeated arm is the mean of its observed trials before pairing. The interval is a percentile bootstrap of that scenario mean: 10,000 draws, seed `20261203`, NumPy's linear percentile at 2.5 and 97.5. Trials are not resampled a second time. The signed-rank test is two-sided, with Pratt's treatment of zeros, SciPy 1.18.1 `wilcoxon(..., method='auto')`. On these samples the automatic method matches the asymptotic approximation. A result is significant only when the Holm-adjusted \(p\)-value is below 0.05 and the interval excludes zero. Otherwise both results are reported and no significance claim is made.

The primary family has size 2. H2 has no signed-rank \(p\)-value, because every difference is zero. H1 is still adjusted with family size 2, so its raw \(p\)-value is multiplied by 2. The secondary family has size 3. H4 likewise has no \(p\)-value. H3 and H4b are adjusted with family size 3.

## H1 — Direct LLM B versus Rule A

Paired scenarios: 82. Underlying B responses: 410. Rule mean fraction 0.841 (624/642 occurrences). Direct LLM mean fraction 0.737 (301.4/642).

\[
\bar d = -0.1049.
\]

Interval: \([-0.1732, -0.0463]\). This interval lies entirely below zero. Seventy-two differences are zero. The other 10 are negative: no scenario has a higher Direct LLM fraction than Rule. The positive rank sum is 0. Raw \(p = 0.001573\). Holm-adjusted \(p = 0.003146\).

H1 meets the dual rule. On this holdout, the pinned configuration `gpt-4o-mini-2024-07-18` has a lower mean scenario fraction than Rule A. The result is about this model, prompt, and temperature. It is not a result about language models in general.

The preregistered estimand is the unweighted scenario mean. The pooled companion is much lower for the model, 301.4/642 against Rule's 624/642, because the misses concentrate in the largest scenarios. That companion is not the test statistic.

## H2 — Final Hybrid versus Rule A

Paired scenarios: 82. Underlying trials: 410. Both means are 0.841, and \(\bar d = 0\) for every scenario. The interval is \([0, 0]\). The signed-rank statistic is undefined, so no \(p\)-value is reported. The interval includes zero.

Final Hybrid does not add verified coverage beyond Rule A on any paired scenario. This is an observed equality on these 82 scenarios. It is not evidence that the methods are equivalent, and it is not a claim about a future model. There is no coverage rescue and no coverage regression.

The additional model path still costs calls, tokens, and latency. Because the coverage interval includes zero, that cost is additional spend without a demonstrated coverage gain.

## H3 — Best Verified A/B versus Rule, minimum remaining minutes

Quality-eligible scenarios: 66, which is above the threshold of 10, so the test is run. A scenario enters when at least one observed trial has both plans at date `PASS`, equal verified counts, and both quality metrics defined. The scenario value is the mean of those trial differences. There are 66 such scenarios. Forty-nine differences are zero. The other 17 are positive. None is negative.

\[
\bar d = 7.74 \text{ minutes}.
\]

Interval: \([4.42, 11.38]\). Raw \(p = 3.98 \times 10^{-5}\). Holm-adjusted \(p = 1.19 \times 10^{-4}\), using family size 3. The dual rule is met. This is a secondary result about spare minutes at matched coverage. It does not change the coverage conclusion of H2.

The largest single difference is `P3G-029`, at 60 minutes. Its deadline-buffer difference on the same trials is \(-21\) days. Across the 66 scenarios the exploratory buffer difference has mean \(-1.02\) days and interval \([-1.83, -0.42]\). The lexicographic rule can prefer spare minutes and accept a shorter deadline buffer. The minutes result is not an improvement in every quality dimension. Buffer has no confirmatory test.

## H4 — Final Hybrid versus Best Verified A/B

Paired scenarios: 82. Every coverage difference is zero. The interval is \([0, 0]\). The signed-rank test is degenerate. Consolidation does not change verified coverage after the better of A and B has been chosen. It is not credited with a gain that B had already achieved, because no such coverage gain occurred. Nine trials select C for quality at equal coverage. Those selections do not change the scenario fraction. C also produces date `FAIL` and `UNKNOWN` candidates; Hybrid does not adopt them when A or B is already verified.

## H4b — Rule full recovery versus CP-SAT satisfiability

Solver-resolved F contains 87 scenarios. The exact McNemar table is:

|  | Solver satisfiable | Solver infeasible |
|---|---:|---:|
| Rule full recovery | 69 | 0 |
| Rule not full recovery | 4 | 14 |

Discordant pairs: 4. Exact two-sided binomial \(p = 0.125\). Holm-adjusted \(p = 0.25\). The bootstrap interval for the paired proportion difference is \([-0.0920, -0.0115]\) and excludes zero. The interval and the adjusted test disagree, so no significance claim is made.

All four discordant scenarios are `P3G-001`–`P3G-004`. The solver status is `OPTIMAL` because the empty assignment is satisfiable. The rule returned a verified empty plan. The full-recovery indicator is defined to be 0 when the required count is 0, so the pair is discordant by that definition. It is not a case of the rule missing a nonempty feasible plan.

On the 83 nonempty resolved scenarios the descriptive split is 69 both positive, 14 both negative, and 0 discordant. There is no nonempty scenario in which CP-SAT proves feasibility and Rule A fails to return a verified full plan. There is also no verified Rule plan on a proved infeasible instance. `SEARCH_FAILED` does not occur. The 13 `UNKNOWN` scenarios are outside H4b.

CP-SAT is a reference, not a randomly assigned treatment. The test asks whether the heuristic's full-recovery indicator and the solver's satisfiability label disagree on this constructed set. It does not estimate a causal effect of "using a solver".
