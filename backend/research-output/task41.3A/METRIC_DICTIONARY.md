# Phase 3G metric dictionary

Protocol `41.3A-v1`. These definitions are fixed before any evaluation result. Track F and Track P are never combined into one coverage figure.

## Notation

\(S\) is the set of 100 holdout scenarios. Scenario \(s\) has a Track F required set \(R_s\) with size \(n_s = |R_s|\), and a Track P eligible set \(E_s\) with size \(m_s = |E_s|\).

\(T_s\) is the set of trial slots \(t \in \{1,2,3,4,5\}\) for which arm B received a provider response. A timeout, HTTP 429, or HTTP 5xx that exhausts the two transient retries is not in \(T_s\). A response that fails to parse is in \(T_s\).

\(v(a,s)\) is the verified occurrence count of a once-only arm \(a\) on scenario \(s\). \(v(a,s,t)\) is the same count for trial \(t\). Verified count is the number of required items placed by the candidate when the date verdict is `PASS`. `FAIL`, `UNKNOWN`, a missing candidate, and a not-run verifier contribute 0 only when a response exists and the dictionary below says the count is observed. A provider failure is missing, not 0.

The scenario fraction for a once-only arm is \(f(a,s) = v(a,s) / n_s\) when \(n_s > 0\). For a repeated arm it is

\[
\bar f(a,s) = \frac{1}{|T_s|} \sum_{t \in T_s} \frac{v(a,s,t)}{n_s}.
\]

If \(T_s\) is empty, \(\bar f(a,s)\) is missing.

The primary inferential summary is the unweighted mean of scenario fractions over the analysis set. A pooled ratio \(\sum v / \sum n\) is reported beside it as a descriptive companion. The pooled ratio lets large scenarios dominate and is not the test statistic.

Empty required sets do not enter the primary mean. They have their own row.

## Analysis sets

| Set | Membership | Used for |
|---|---|---|
| Primary F | \(n_s > 0\), and the arm’s value is observed | H1, H2, H4, full-recovery rates |
| Empty F | \(n_s = 0\) | Empty-set row only |
| Quality-eligible | Both plans have verdict `PASS`, equal verified counts, and both quality metrics defined | H3 and the deadline-buffer exploration |
| Solver-feasible F | Track F CP-SAT status `OPTIMAL` and the satisfaction model is satisfiable | Feasible-only coverage |
| Solver-resolved F | Track F status `OPTIMAL` or `INFEASIBLE` | H4b and exact gaps |
| Primary P | \(1 \le m_s \le 100\), product procedure returned a verdict | Track P coverage |
| Scope-rejected P | \(m_s > 100\) | Rejection count only. No silent truncation |
| Domain-unknown | The solver was not built because a required fact is missing | `UNKNOWN` with reason `insufficient_information` |

Generator stratum labels are descriptive. They do not define Solver-feasible F.

## Recovery effectiveness

### Candidate delivery

A trial delivers a candidate when the parser returns an assignment list, including a list that is empty because the model claimed `INFEASIBLE` or `NOT_EVALUABLE`. Delivery rate for arm B:

\[
\frac{|\{(s,t): t \in T_s \text{ and a candidate object was parsed}\}|}{|\{(s,t): t \in T_s\}|}.
\]

The primary rate uses Primary F. The empty-set delivery rate is reported separately. An empty-set success is not added to the primary rate.

### Parseability

Among trials in \(T_s\), the parseability rate is the proportion whose raw text parses as the frozen schema. A provider failure is excluded from the denominator and listed in the provider-error count. Parse failure is observed and has verified coverage 0.

### Raw occurrence coverage

Raw coverage counts proposed placements of required items, whether or not the verdict is `PASS`. The scenario fraction uses the same division as verified coverage, with the raw count in the numerator. Raw coverage is descriptive. It is not a success metric.

### Verified occurrence coverage

Observed verified count, as defined above. Primary summary:

\[
\frac{1}{|S^\star|} \sum_{s \in S^\star} \bar f(a,s),
\]

where \(S^\star\) is Primary F and \(\bar f\) reduces to \(f\) for Rule A. Report also the pooled companion \(\sum_s \bar v_s / \sum_s n_s\), with \(\bar v_s\) the trial-mean verified count.

`UNKNOWN`, including a provisional `UNKNOWN` plan, adds 0 to the verified numerator. It remains in the verdict distribution.

### Scenario-level full recovery

Rule indicator \(y(A,s) = 1\) when \(n_s > 0\), the date verdict is `PASS`, and \(v(A,s) = n_s\). Otherwise 0, if the rule finished. If the rule was not run, the indicator is missing.

For a repeated arm,

\[
\bar y(a,s) = \frac{1}{|T_s|} \sum_{t \in T_s} \mathbf{1}\{v(a,s,t) = n_s \text{ and the verdict is PASS}\}.
\]

The full-recovery rate is the mean of these values over Primary F. A scenario with \(n_s = 0\) is not a full-recovery success in this rate. Its success condition is a verified empty plan, reported on the empty-set row.

### Feasible-only coverage

Restricted to Solver-feasible F. The fraction is still \(v / n_s\), and the mean is unweighted across those scenarios. Scenarios whose solver status is `UNKNOWN`, `NOT_MODELLED`, or `MODEL_INVALID` are excluded and counted. They are not treated as infeasible.

This set is defined by the solver, not by the stratum name. It can be computed only after the solver has run. The definition itself is fixed now.

### Per-scenario recovery fraction

\(f(a,s)\) or \(\bar f(a,s)\), stored for every scenario. Aggregates are summaries of these fractions. Publications that quote a single percentage also quote \(n_s\) and the analysis set.

### Track P partial coverage

For \(s\) in Primary P, product verified count \(c_s\) divided by \(m_s\). The product count is the verified size of the subset returned after an `INFEASIBLE` full probe, or \(m_s\) when the full probe itself verifies every eligible miss, or 0 when the procedure returns no passing subset. A full-probe `SEARCH_FAILED`, `UNKNOWN`, or `INSUFFICIENT_INFORMATION` has product count 0 and does not receive a subset. That 0 is observed, because the procedure finished, and the outcome column records why.

Scope-rejected scenarios do not contribute \(c_s / m_s\).

### Exact-reference coverage gap

Track F, when the solver status is `OPTIMAL` and satisfiable: the reference coverage is \(n_s\), so the gap in occurrences is \(n_s - v(a,s)\), and the gap in fraction is \(1 - f(a,s)\). When the solver status is `INFEASIBLE`, the reference coverage is 0. A positive heuristic count cannot occur under a correct verifier; if it does, the scenario is `MODEL_INVALID` and the gap is not reported. When the solver status is `UNKNOWN`, no exact gap is reported. A bound is reported only if the solver log contains a proved bound, which a pure feasibility model may not.

Track P, when the solver status is `OPTIMAL` with maximum \(c^\star_s\): the gap is \(c^\star_s - c_s\). When the status is `FEASIBLE` and the log contains an upper bound \(u_s\), the reported quantity is the gap bound \(u_s - c_s\), labelled as a bound. It is not called an optimality gap.

## Constraint behaviour

### Date verdict distribution

Counts of `PASS`, `FAIL`, `UNKNOWN`, and not-run, by arm and track. Not-run means the verifier was not invoked. It is not `UNKNOWN`.

### Violations

For each verifier code that the frozen checker can emit, store the number of scenarios in which the code appears at least once, and the number of occurrence-level or date-level hits. The scenario percentage uses Primary F or Primary P as the denominator, and the denominator is printed beside the percentage. Codes are not collapsed into a single failure rate in the primary table.

### Feasibility-label agreement

Agreement is the proportion of observed model responses whose feasibility field matches the reference class. The reference class is the solver class when the solver is resolved: satisfiable `OPTIMAL` maps to `FEASIBLE`, `INFEASIBLE` maps to `INFEASIBLE`, and domain-level insufficient information maps to `NOT_EVALUABLE`. Generator intentions are not the reference. Unresolved solver scenarios are excluded from this proportion and counted.

### Proven infeasibility, search exhaustion, insufficient information

These are planner or solver statuses, not verdicts.

| Status | Meaning in the report |
|---|---|
| `INFEASIBLE` | The rule search finished, a bound fired, or the solver proved the model unsatisfiable |
| `SEARCH_FAILED` | The rule node cap or the product probe budget stopped the search |
| `INSUFFICIENT_INFORMATION` | The rule planner refused to invent a missing fact |
| `UNKNOWN` | The verifier could not evaluate a check, or the solver stopped on its time limit |
| `NOT_MODELLED` | Domain facts were insufficient, so no CP-SAT model was built. Reported under `UNKNOWN` with that reason |
| `MODEL_INVALID` | The encoding or the solver candidate failed an independent check |

`SEARCH_FAILED` is not counted as proved infeasibility. `UNKNOWN` is not counted as verified coverage.

### Provider, schema, and parse errors

Provider errors are excluded from coverage denominators and tabulated. Parse and schema errors stay in the coverage denominator with verified count 0. The two rates are printed side by side so a zero coverage figure cannot hide a provider outage.

## Schedule quality

Minimum remaining daily minutes and deadline buffer use the frozen scorer in `hybridRecovery.ts`. A metric that is undefined for either member of a pair is omitted for that pair. The number of scenarios contributing to each comparison is part of the result.

Lexicographic order, when two verified plans are compared, is the frozen order: higher minimum remaining minutes, then higher deadline buffer, then the earlier source in the order A, B, C.

| Quantity | Definition |
|---|---|
| Strict improvement | The selected source is later than the incumbent and the lexicographic comparison is strictly greater, or verified coverage is strictly greater |
| Coverage rescue | Final Hybrid verifies at least one required item and Best Verified A/B verifies none |
| Coverage-preserving quality improvement | Verified counts are equal and positive, both quality metrics exist, and the lexicographic comparison is strictly greater |

Rescue and strict-improvement rates use Primary F as the denominator. The quality-eligible subset is an additional denominator and is always printed. A quality difference is not reported for a pair whose verified sets differ in size.

Track P compares remaining minutes or deadline buffer with the lexicographic solver only when \(c_s = c^\star_s\) and the secondary model finished `OPTIMAL`.

## Computational efficiency

| Quantity | Boundary |
|---|---|
| Planner runtime | Rule or product search only, excluding the provider |
| Verification runtime | `verifyRecoveryPlan` only |
| End-to-end latency | From the start of the scenario-trial until its record is sealed, including provider time |
| Solver runtime | CP-SAT wall time for that model, excluding verifier recheck, which is stored separately |
| Search nodes | The counter the rule search already increments. Product partial search also stores probe count |
| Model calls | Logical B or C requests. Transient retries are attempts, not extra logical calls |
| Input and output tokens | Provider usage fields. Missing fields stay null |
| Estimated cost | Observed tokens times the price confirmed before the first paid call. Null tokens produce a null cost |

Provider inference time, local runtime, and MCP transport time are separate columns. E1 transport time is not added to model latency. The Task 37 pricing URL is the historical source. The confirmed price card used for Phase 3G is written into the manifest. Costs are not invented for November 2026 runs, and they are not invented for Phase 3G rows whose usage fields are null.

## Denominators that must appear in every table

Every percentage is printed as a count over a named denominator. The primary coverage denominator is the number of scenarios in Primary F, or Primary P, not 100, whenever empty-set or scope-rejected scenarios have been removed. The removed count is in the same table.
