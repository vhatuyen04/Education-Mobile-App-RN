# Exact solver formulation

The reference is a research-only OR-Tools CP-SAT program in `py/phase3g/cpsat_reference.py`. It does not call `planRuleRecovery`, and it does not read a certificate while searching. Production code under `backend/src` does not import it. OR-Tools is absent from `backend/package.json`.

## Environment

| Item | Value |
|---|---|
| Python | 3.13.5 |
| Package | `ortools==9.14.6206` |
| Installation | `pip install ortools==9.14.6206` inside `C:\Users\hatuy\.cache\phase3g-ortools` |
| Lock | `dependency-lock.txt` |
| Workers | 1 |
| Random seed | 1 |
| Track F primary limit | 30 seconds |
| Track P primary limit | 60 seconds |
| Lexicographic limit | 30 seconds |

The published line `9.14.4572` does not exist. The protocol left the package version to be recorded at installation, and the installed version is `9.14.6206`.

## Decision variables

For each required or eligible occurrence \(i\) and each date \(d\) that the occurrence may use, the model has a binary variable \(x_{i,d}\). A variable is created only for a date that survives the applicable eligibility, occupancy, and capacity filters.

Track F requires

\[
\sum_{d \in E_i} x_{i,d} = 1.
\]

An occurrence with an empty eligible set posts the contradiction \(0 = 1\).

Track P requires

\[
\sum_{d \in E_i} x_{i,d} \le 1
\]

and maximises the assigned count. The empty assignment remains available.

Same-step uniqueness is a separate inequality: for one step and one date, the variables of that pair sum to at most one.

## Dates and occupancy

The open interval is the inclusive civil span from the as-of date to the deadline. Explicit blocked dates and blocked weekdays are removed. Sunday is weekday 0, matching the frozen calendar.

Track F then removes dates on which that step is already `DONE`. That is the historical `preservedByStep` contract. Completed occurrences of an edited step are retained as fixed activities when a candidate is verified.

Track P removes every date the original step already occupies, including occurrences, unscheduled completions, and completions outside the window. That is the product `occupiedByStep` contract. Product recovery uses a shadow step, so the original TODO, FUTURE, and DONE load remains in the daily total.

A daily step that already occupies every date through the deadline therefore has no product date. The two occupancy rules are shared preprocessing. They are documented limits on the independence of the search, and they are encoded directly rather than copied from a Rule Planner decision trace.

## Workload

When the workload view is limited, a date whose known load plus the activity duration already exceeds the limit is removed before the variable is created.

Track F posts, for every open date and every date that already carries known load,

\[
\text{existing}(d) + \sum_i \text{duration}(i)\, x_{i,d} \le L.
\]

The inequality is posted whether or not a recovery uses the date. This is the historical `all_dates` contract.

Track P introduces a Boolean indicator that is true exactly when at least one recovery uses the date, and posts the capacity inequality only under that indicator. A date that receives no recovery is not rejected for historical load. This is the `recovery_dates` contract.

Explicit `UNRESTRICTED` workload, with no numeric limit, posts no capacity inequality and permits a null duration. A missing numeric limit, and a workload status other than `UNRESTRICTED`, does not become an unlimited capacity.

## Missing information

The following facts are not invented: durations, daily limits, availability, recurrence schedules, and existing occupancy.

The model is not built, and the recorded status is `UNKNOWN` with reason `insufficient_information`, when any of these holds:

- a step has no definite schedule;
- availability is null;
- the deadline is missing;
- the daily limit is missing;
- a relevant duration is missing and a one-minute lower bound does not already exceed \(L\).

The native solver status is then null. The domain outcome is separate from solver uncertainty.

A one-minute lower bound may prove a Track F contradiction when it already exceeds \(L\), or when known load plus unknown activities already exceeds \(L\) on a date that `all_dates` checks. The proof is an explicit CP-SAT model containing \(0 = 1\). If that model is not proved unsatisfiable, the result is `MODEL_INVALID`. The lower bound is not stored as a manufactured duration.

A solver result on a relaxation does not certify the original problem. Where the facts required for certification are absent, the record stays at the domain outcome.

## Statuses

The native CP-SAT status is stored beside the domain outcome. The recorded values are `OPTIMAL`, `FEASIBLE`, `INFEASIBLE`, `UNKNOWN`, and `MODEL_INVALID`.

For the Track F satisfaction model, a finished satisfiable search is `OPTIMAL` and a finished unsatisfiable search is `INFEASIBLE`. A time limit without a proof would be `UNKNOWN` with reason `time_limit`. That reason did not occur on the primary models in this task.

For Track P, `OPTIMAL` means the maximum coverage is proved. `FEASIBLE` would mean an incumbent exists and the optimum is not proved. The objective value and the best bound are both stored. An exact optimality gap is not reported unless the optimum is established.

A product eligible count above 100 is `PRODUCT_SCOPE_REJECTED`. No model is built for a prefix of that list.

Each record also stores the objective value when the model has one, the best bound, wall time, conflict count, branch count, worker count, seed, time limit, candidate assignments, track, and information status.

## Quality reference

The quality model is a second CP-SAT model. It is built only after the primary model is `OPTIMAL`, and only when the workload view has a numeric limit. Unrestricted workload leaves minimum remaining minutes undefined, and the quality status is `UNDEFINED`.

The model fixes the Track P assigned count at the proved optimum. Track F already assigns every occurrence. It then maximises

\[
\text{minimum remaining} \times (|D| + 1) - \text{latest date index}.
\]

The weight makes the minimum remaining daily minutes the first objective and the earlier latest date, hence the larger deadline buffer, the second. Remaining minutes are limit minus known load minus assigned recovery load. On Track P the minimum is taken over dates that receive a recovery. This is remaining daily capacity. It is not classical activity slack.

On the holdout, the Track F quality model was run wherever the primary model was `OPTIMAL` and the metric was defined. The Track P quality model was run on the twelve development fixtures. It was not run on the holdout: the protocol uses that model as a secondary reference after the recovered count is fixed, and the product verified counts that would be compared with it do not yet exist.

## Verifier

Every candidate with an assignment list is checked by the frozen `verifyRecoveryPlan`. Track F is checked on the original snapshot, with completed occurrences of edited steps preserved and with scope `all_dates`. Track P is checked on the shadow projection, with scope `recovery_dates`, and an assignment that reuses an occupied original date is rejected.

The acceptance test is the date verdict `PASS`. The metric dictionary defines the verified count from that date verdict. Start times are omitted, so `TIME_CONFLICT` can remain unevaluated and the combined verdict can be `UNKNOWN` while the date verdict is `PASS`. A date verdict other than `PASS` changes the solver record to `MODEL_INVALID` with reason `verifier_rejected_solver_candidate` and stops the task. No candidate took that path.

## Enumeration

`enumerate_oracle.py` does not import OR-Tools. It takes the same eligible-date lists and tests assignments by direct arithmetic: uniqueness, and workload under the track's scope. Track P includes an explicit unassigned choice for every occurrence. Every development fixture is enumerated. A holdout instance is enumerated when it has at most three occurrences and at most five eligible dates. Quality is compared inside the maximum coverage.

## Shared preprocessing

`eligibility.py` supplies the date lists, the known load, and the information decision to both the CP-SAT model and the oracle. The materialiser uses the frozen snapshot builder to construct the input and the frozen verifier to accept a construction certificate before the solver runs. The search itself does not replay the Rule Planner. The shared date and load classification is the limit on reference independence.
