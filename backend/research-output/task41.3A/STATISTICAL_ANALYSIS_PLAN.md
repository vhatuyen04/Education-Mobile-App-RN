# Phase 3G statistical analysis plan

Protocol `41.3A-v1`. This plan is written before any Phase 3G result. The scenario is the experimental unit. The five model trials are nested inside the scenario. Occurrences are not independent observations. Trial slots are not independent observations. A test that treats the 500 trial rows, or the individual occurrences, as the sample is not a result of this protocol.

Uncertainty computed here is uncertainty over the 100 constructed scenarios and over the repeated draws from the pinned provider. It is not a confidence interval for a population of real users.

## Scenario-level aggregation

Rule A, the product partial procedure, and each CP-SAT model contribute one number per scenario.

For Direct LLM B, Consolidation C, Best Verified A/B, and Final Hybrid, the scenario value is the arithmetic mean of the observed trial values. Observed trials are the set \(T_s\) in the metric dictionary. The mean is computed before any cross-scenario test.

Binary full recovery for a repeated arm is the proportion of observed trials that fully recover the required set. It is a scenario-level proportion in \([0,1]\), not five binary rows.

## Descriptive statistics

For every primary metric and every arm, the report contains:

- the analysis-set size,
- the unweighted mean of the scenario values,
- the unweighted standard deviation,
- the median and the minimum and maximum,
- the pooled occurrence ratio where the metric has an occurrence numerator,
- the count of missing scenario values and the reason counts.

Track F and Track P are separate tables. Stratum tables are exploratory and use the same summaries without a new confirmatory test.

## Primary comparisons

H1 and H2 use the paired scenario difference

\[
d_s = \bar f(\text{comparison arm}, s) - f(\text{Rule A}, s)
\]

on Primary F, excluding scenarios where either side is missing. Let \(n_d\) be the number of complete pairs.

The estimand is \(\mathbb{E}[d_s]\) over the constructed holdout, with the mean estimated by \(\bar d = n_d^{-1} \sum d_s\).

The interval is a percentile bootstrap. Resample \(n_d\) scenarios with replacement, 10,000 times, seed `20261203`. Each draw keeps the scenario’s aggregated value. It does not resample trials inside the scenario a second time, because the trial mean is already the scenario summary. The 95% interval is the 2.5th and 97.5th percentiles of the 10,000 bootstrap means. If \(n_d < 2\), the interval is not computed and the comparison is reported as not estimable.

The paired test is a two-sided Wilcoxon signed-rank test on \(d_s\), with the usual Pratt handling of zeros: zeros are retained and reduce the evidence against the null. The bootstrap interval is the primary uncertainty statement. The Wilcoxon test is the primary \(p\)-value. They answer the same predefined comparison. If they disagree about whether the interval or the test excludes the null, both are reported and no significance claim is made.

H1 and H2 are a family of two tests. Holm’s adjustment is applied to their two Wilcoxon \(p\)-values. A result is called statistically significant only when the Holm-adjusted \(p\)-value is below 0.05 and the bootstrap interval excludes zero. Either condition alone is not sufficient.

The point estimate reported with H1 and H2 is \(\bar d\), together with the mean of each arm. No standardised effect size is required. \(\bar d\) is already a fraction of the required set.

## Secondary comparisons

The secondary family is H3, H4, and H4b. Holm’s adjustment is applied inside this family of three. The same dual requirement, adjusted \(p < 0.05\) and an interval that excludes the null, applies. Secondary findings are labelled secondary.

H3. On the quality-eligible subset, the paired difference is Best Verified A/B minimum remaining minutes minus Rule A minimum remaining minutes, using the trial mean of that difference where more than one trial is quality-eligible. The same bootstrap and Wilcoxon procedures are used. If fewer than 10 scenarios are quality-eligible, the test is not run. The point estimate, the subset size, and the bootstrap interval are still reported when \(n_d \ge 2\). Deadline buffer is exploratory on this same subset and has no confirmatory test.

H4. The paired difference is the Final Hybrid scenario fraction minus the Best Verified A/B scenario fraction. The same bootstrap and Wilcoxon procedures are used. Rescue counts and strict-improvement counts are descriptive rates with bootstrap intervals on the scenario mean of the corresponding 0/1 indicator. Those intervals are not an extra family of tests.

H4b. One binary pair per scenario in Solver-resolved F: Rule full-recovery indicator versus solver satisfiability. Solver `INFEASIBLE` is coded 0. Solver satisfiable `OPTIMAL` is coded 1. The test is an exact McNemar test on the two discordant cells. The bootstrap interval is the percentile interval of the difference in paired proportions, using the same 10,000 draws and the same seed. McNemar is not applied to model trials, to occurrences, or to Track P.

## Reference gaps

H6 and H6P are estimation only. There is no null hypothesis and no \(p\)-value.

For each arm, report the mean gap over scenarios where an exact gap exists, its bootstrap interval under the same resampling scheme, and the count of scenarios that have only a bound or no comparison. A mean gap of zero is not reported as equivalence. The interval is the statement of precision.

Track P gap bounds are summarised separately from exact gaps. A table that mixes them is not produced.

## Cost and latency

H5 reports the paired scenario difference in logical model calls, input tokens, output tokens, estimated cost, and end-to-end latency, relative to Rule A. Rule A has zero model calls and a null token count. The token and cost differences are therefore the model arm’s own totals, among scenarios where those fields are non-null. Latency differences use the paired end-to-end times. Bootstrap intervals use the same seed and draw count. There is no significance test.

The reporting rule from the protocol stands: a coverage interval that includes zero is described as additional cost without a demonstrated coverage gain. A coverage interval that lies above or below zero is reported with the cost interval beside it. The study does not compute a cost-effectiveness ratio and does not declare a price at which the gain would be justified.

## Missing data and failed responses

| Situation | Primary analysis | Sensitivity, predefined |
|---|---|---|
| Provider failure after the allowed retries | Scenario-trial missing. Excluded from \(T_s\). If \(T_s\) is empty, the scenario is missing for that arm | Score the failed trial as verified coverage 0 and recompute H1 and H2. Label the result sensitivity |
| Parse or schema failure | Observed. Verified coverage 0 | None. This is the primary coding |
| Rule or solver not run because the job was interrupted | Missing. The scenario is excluded from pairs that need it | None. The run is resumed instead of imputed |
| Solver `UNKNOWN` or `NOT_MODELLED` | Excluded from feasible-only coverage, H4b, and exact gaps | None |
| Quality metric undefined | Pair excluded from H3 | None |
| Scope rejection in Track P | Excluded from coverage means. Counted in the rejection row | None |
| Empty required set | Excluded from primary means. Counted in the empty-set row | A companion table that includes them is descriptive only |

No imputation, no last-observation carry, and no replacement of a failed trial by a later unofficial trial. The sensitivity that scores provider failures as zero is the only alternative coding, and it cannot replace the primary table.

## Multiplicity

Confirmatory families are exactly the two named above. Exploratory stratum summaries, violation tables, deadline-buffer summaries, and lexicographic-solver summaries have no \(p\)-value threshold. If a \(p\)-value is computed for an exploratory table by mistake, it is not interpretable as a Phase 3G result.

Holm adjustment is the only multiplicity procedure. It is applied separately inside the primary family and inside the secondary family. It is not applied across families, and it is not applied to bootstrap intervals.

## Subgroups

Stratum-family means of \(d_s\) for H1 and H2 are exploratory. A family with fewer than five scenarios is listed and not given an interval. Intervals, when shown, use the same bootstrap inside that family and are labelled exploratory. They are not Holm-adjusted confirmatory tests.

No subgroup is added after seeing which stratum moved.

## What a negative or null result means

If \(\bar d\) is near zero and the interval includes zero, the report says that this holdout did not show a difference on that comparison. It does not say the methods are equivalent. It does not say the historical Task 37 ordering has been replicated or overturned.

If no model trial verifies more occurrences than Rule A, that observation is reportable as a description of these 100 scenarios. It is still not an equivalence proof, and it is not a statement about future models.

Statistical significance is claimed only under the dual rule above. A single small \(p\)-value with an interval that includes zero is described as unstable on this sample, not as a finding.

## Software

The later analysis script uses this plan without choosing between tests after seeing the data. The bootstrap seed, the draw count, the Holm families, and the dual significance rule are constants. The script’s hash is stored in the manifest when it is written. This protocol does not depend on a particular statistics package, and it does not name a package version that has not been installed.
