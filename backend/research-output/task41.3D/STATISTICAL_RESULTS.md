# Statistical results

Software: Python 3.12, NumPy 2.5.5, SciPy 1.18.1, pandas 3.1.2, Matplotlib 3.11.2, in `C:\Users\hatuy\.cache\phase3g-stats`. Nothing was added to the production manifest. The command, from `backend/`, is:

```text
C:\Users\hatuy\.cache\phase3g-stats\Scripts\python.exe research-output\task41.3D\py\analyse.py
```

A second run with the same seed reproduced the H1 interval exactly.

## Analysis sets

Primary F has 96 scenarios with a positive required count. The paired set used by H1, H2, and H4 has 82 scenarios, those in which Direct LLM B received a response. Empty F is four scenarios. Solver-feasible nonempty F is 69 scenarios. Solver-resolved F is 87. Primary P is 94 scenarios with 1 to 100 eligible occurrences. Forty-four of the proved Track P optima are positive. Thirty-seven nonempty proved optima are zero. Those two groups are not one headline rate.

## Track F arms on the 82 paired scenarios

| Arm | Scenarios | Mean fraction | SD | Median | Pooled occurrences |
|---|---:|---:|---:|---:|---|
| Rule A | 82 | 0.841 | 0.367 | 1 | 624/642 |
| Direct LLM B | 82 | 0.737 | 0.433 | 1 | 301.4/642 |
| Best verified A/B | 82 | 0.841 | 0.367 | 1 | 624/642 |
| Consolidation C | 82 | 0.793 | 0.398 | 1 | 393/642 |
| Final Hybrid | 82 | 0.841 | 0.367 | 1 | 624/642 |

On all 96 Primary F scenarios, Rule's mean is 0.719 and the pooled companion is 624/859. The 14 infeasible scenarios account for the difference between 859 and 642. Best Verified A/B and Final Hybrid copy Rule's coverage. They do not raise it.

Direct LLM delivery and parseability use the 410 responses. Six do not parse as a usable plan. Parseability is 404/410. Verified coverage of a parse failure is 0. The mean raw trial fraction is 0.911 and the mean verified trial fraction is 0.737. The verifier removes proposed placements that do not earn a date `PASS`.

Feasibility-label agreement on resolved trials was 340/345 in Task 41.3C. The five disagreements are the five trials of `P3G-090`: the model says `NOT_EVALUABLE`, the date verdict is `PASS`, and the Track F reference is `OPTIMAL`.

Empty-set outcomes are four verified empty plans. Insufficient information is 13 scenarios. The model was called on those 13. Its scenario fraction is 0, as is Rule's. Search exhaustion: 0 scenarios.

## Repeated trials

Among the 82 scenarios, Direct LLM is fully verified on all five trials in 59, on three trials in 1, on two trials in 2, and on no trial in 20. Temperature 0 did not make every scenario identical across repetitions. The three variable scenarios are nested draws, not three extra scenarios. Rule was not duplicated into 500 rows.

## Missing data

The primary coding excludes provider failures from \(T_s\). None occurred after the allowed retry. The predefined sensitivity, which would score such a failure as zero, therefore has the same H1 and H2 results. Logical skips remain outside \(T_s\). Parse failures remain inside, at coverage 0.

## What is not claimed

Non-significance is not equivalence. A zero gap on a finite holdout is not a guarantee for the next scenario. Occurrences and the five trials are not the sample size of the tests.
