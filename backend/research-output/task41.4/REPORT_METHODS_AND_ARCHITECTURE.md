# Report-ready methods and architecture

Use this chapter material as the source for formulation, algorithms, and system description. The symbols follow `EXPERIMENT_HISTORY.md` and `task41.3B/EXACT_SOLVER_FORMULATION.md`. The search procedures are the frozen implementations. They are not a claim that the heuristic solves the integer program to optimality.

## Formulation

An occurrence \(i\) belongs to step \(s(i)\) and has an original civil date \(m_i\). The snapshot status is DONE, MISSED, TODO, or FUTURE. The window \(W\) runs from the as-of date through the deadline when both bounds are known. \(E_i \subseteq W\) is the set of dates that are not availability-blocked and are not already occupied under the contract in force. \(x_{i,d} \in \{0,1\}\) assigns item \(i\) to date \(d \in E_i\).

Same-step uniqueness, for every step \(s\) and date \(d\):

\[
o_{s,d} + \sum_{i:s(i)=s} x_{i,d} \le 1.
\]

When duration \(p_s\) and a numeric daily limit \(L\) are known, checked dates satisfy

\[
e_d + \sum_i p_{s(i)} x_{i,d} \le L.
\]

Explicit unrestricted workload, with no numeric limit, posts no capacity inequality. Omitting the limit is not that status. A missing duration, limit, availability value, deadline, or schedule is not invented. If a one-minute lower bound already exceeds \(L\), the workload check can fail. Otherwise a missing duration leaves workload unevaluated and the date verdict is `UNKNOWN`.

Date-level `PASS` means the evaluated date checks passed. It does not establish freedom from clock-time conflict. Plans in this study have no start times, so `TIME_CONFLICT` is unevaluated. On the Phase 3G replay, combined `PASS` is 0 of 1,143 plans.

### Track F, declared full recovery

\[
\sum_{d \in E_i} x_{i,d} = 1 \quad \text{for every required } i.
\]

Workload uses `all_dates`: the capacity inequality is posted on open dates and on dates that already carry known load, whether or not a recovery uses them. Occupancy keeps DONE dates of an edited step and drops TODO and FUTURE load of that step. This is the historical research contract.

### Track P, product partial recovery

The product first probes the full-recovery equations. After `INFEASIBLE` it replaces them with

\[
\sum_{d \in E_i} x_{i,d} \le 1
\]

and searches for a large verified subset. The reference maximises \(\sum x_{i,d}\). Workload uses `recovery_dates`: capacity is imposed only on dates that receive a recovery. A shadow step keeps the original TODO, FUTURE, and DONE load in \(e_d\), and every date the original step occupies is closed. Lookback is 14 days, the horizon constant is 366, and at most 100 eligible misses are selected. Counts above 100 are rejected. They are not truncated.

The two contracts do not measure the same assignment problem. Daily recurrence is the main reason Track F can verify 624 required occurrences where Track P's proved maximum on the in-scope nonempty set is much smaller: a daily step can occupy every product date.

### CP-SAT reference

The reference is a research-only OR-Tools model, version 9.14.6206, one worker, seed 1. It does not call `planRuleRecovery`. A variable exists only for a date that survives the applicable filters. An empty Track F eligible set posts \(0 = 1\). Track P always admits the empty assignment. A second model optimises the lexicographic quality objective only where coverage is fixed at a proved value. `OPTIMAL` on the feasibility or coverage model is not, by itself, a proved quality optimum. `SEARCH_FAILED` is not a solver status. `UNKNOWN` means the model was not built because a fact was missing.

### Worked examples from the archive

`P3G-067` is a partial-opportunity scenario. The product verified count equals the proved Track P maximum of 1 out of 3 eligible occurrences. The singleton is a successful partial recovery. It is not full recovery, and it is not a gap.

`P3G-075` is missing a duration. CP-SAT remains `UNKNOWN`. Rule returns `INSUFFICIENT_INFORMATION`. The product can still see no free date and return a structural infeasibility. Those three labels are not interchangeable. Missing information was not turned into a proof that no plan exists.

The documented two-date illustration in `EXPERIMENT_HISTORY.md` is the right classroom example of uniqueness: two misses of one Monday-and-Wednesday step, eligible dates 8 and 10 December, 30 minutes against a limit of 60. Both misses fit on different dates. Both on one date break uniqueness. Removing 10 December proves that maximum coverage is one. That illustration is not a holdout row.

## Algorithms

### 1. Rule Planner

Input: the Track F snapshot and the required set. Output: `PLAN_GENERATED` with an assignment, `INFEASIBLE`, `INSUFFICIENT_INFORMATION`, or `SEARCH_FAILED`.

```text
if a required fact or a definite schedule is missing:
    return INSUFFICIENT_INFORMATION
order items by fewest eligible dates, then longer duration,
    then missed date, then step id
search the earliest open date first, with backtracking
prune a branch whose remaining minutes cannot hold the rest
if the node count reaches 256:
    return SEARCH_FAILED and a null plan
if the search finishes with no complete placement:
    return INFEASIBLE and a null plan
return PLAN_GENERATED
```

The node cap makes the search incomplete. `SEARCH_FAILED` is neither feasibility nor infeasibility. A finished enumeration with no complete placement is a proof for that constraint set and that order. The procedure does not optimise remaining minutes or deadline buffer. It is not branch-and-bound on the lexicographic objective. Phase 3B and the Phase 3D rule run used earlier behaviour. Do not attribute this pseudocode to those summaries.

### 2. Direct LLM candidate

Input: the same recovery context, prompt `tdk-recovery-prompt-v8`, without the rule's assignment list. Output: a JSON object, or a transport failure.

The Phase 3G runner calls the model only when Rule has not returned `INFEASIBLE` and has not verified an empty plan. The candidate is therefore independently generated under a Rule-conditioned execution policy. It is not an unrestricted standalone benchmark. Temperature is 0, the response format is a JSON object, and the output cap is 2,000 tokens. Temperature 0 did not make every scenario identical across five trials. An invalid response or a missing candidate scores verified coverage 0 and stays inside the paired denominator. A provider failure that exhausts the retry is missing and is excluded. None occurred.

### 3. Date-level verifier

Input: a candidate assignment and the snapshot under the contract's occupancy and workload scope. Output: date verdict `PASS`, `FAIL`, or `UNKNOWN`, plus violation codes.

`PASS` counts toward verified coverage. `FAIL` and `UNKNOWN` count as zero verified coverage. `UNKNOWN` is not infeasibility. A rejection is a property of that candidate. It is not a proof that no other assignment exists. A verified assignment is feasible for the checks that ran. It is not a proof of maximum coverage or of lexicographic optimality. One candidate may carry several codes, so code counts do not partition the invalid candidates.

### 4. Best Verified A/B

Input: the Rule candidate and the verified model candidate from the same trial. Output: one selected candidate, or neither.

The selector keeps a candidate only when the date verdict is `PASS`. It prefers higher verified coverage, then a larger minimum of remaining daily minutes, then a larger deadline buffer. If B is absent, invalid, or worse, A is retained. Nonnegative quality differences are therefore influenced by the policy. H3 measures that policy on the 66 scenarios where both plans are verified, coverage is equal, and both metrics are defined. It does not measure an unrestricted comparison of every model plan with every rule plan.

### 5. Consolidation and Final Hybrid

Input: the verified A and B candidates, when the execution policy calls the model again. Output: a third candidate C.

Final Hybrid applies the same lexicographic rule to A, B, and C. It adopts C only when C is verified and preferable. It does not adopt a `FAIL` or `UNKNOWN` consolidation. On Phase 3G, Hybrid's coverage equals Best A/B on every paired scenario, so C is not credited with a coverage gain that selection had already achieved. Nine trials select C for quality at equal coverage.

### 6. Product partial search

Input: the product-eligible set, or a scope rejection when the eligible count exceeds 100. Output: full recovery, a verified subset, `INFEASIBLE`, `NO_ELIGIBLE`, or `PRODUCT_SCOPE_REJECTED`.

```text
probe the full-recovery equations with a 256-node budget
if the probe returns PLAN_GENERATED:
    return that verified full plan
if the probe returns INFEASIBLE:
    search subsets with at most 16 probes and 2048 nodes
    return the best verified subset found, which may be empty
```

The subset is the best plan inside the budget. It is not, by the search alone, a proof of maximum coverage. Phase 3G's exact comparison is a separate CP-SAT model. The historical research runners did not use this partial procedure as their success rule. `recoveryPlanner.generate` and the product's second, 8,192-token prompt are not part of the Phase 3G evaluation.

### 7. Reference models

Track F posts the equality and asks for satisfiability, then, where required, a second quality model at fixed coverage. Track P posts the inequality and maximises coverage, then scores quality only for a proved coverage value. A bound without `OPTIMAL` is reported as a bound. It is not rewritten as an exact gap. Spare minutes are remaining daily capacity after the assigned recoveries. They are not classical RCPSP activity slack.

## System architecture

SmartGoal is an Android-first React Native and Expo client, an Express and Prisma backend, PostgreSQL, and S3 for proof videos. Account, goals, proof, and dashboard live under `/auth`. Recovery is mounted at `/auth/goals/:goalId/recovery`. Progress counts completed occurrences against expected occurrences. A recovery move removes the missed date from the expected set when that date is in the window and adds the recovery date when that date is in the window. Explicit goal completion can change Goal Streak and, for an eligible AI goal, XP. Ranking scores are credited when an administrator approves a proof video, and that approval can award zero under the anti-farm and duplicate-award checks.

```text
Mobile client
    |  JWT access token, rotating refresh token
    v
Express API  ---- PostgreSQL
    |                |
    |                +-- goals, occurrences, proofs, refresh digests
    |
    +-- /mcp  product server
            bearer sgmcp_ token
            goals:read | recovery:compute | recovery:write
            |
            +-- read context and compute a plan
            +-- prepare_recovery_application
                    only after date PASS
                    |
                    v
              pending confirmation, short lifetime
                    |
                    v
              signed-in browser confirmation
                    |
                    v
              lock, recompute fingerprint, write once
              second submit -> HTTP 409
```

The research fixture server is a different program. It exposes context, rule, and verify for cases `C01`–`C42`, with no database. The Phase 3G acceptance check used a third, research-only stdio adapter over the same dispatch as the runner. That adapter refuses `prepare_recovery_application`. Payload agreement on that adapter is not a benchmark of the product HTTP server.

Read-only scopes cannot prepare a write. Write scope can prepare a proposal. Only the signed-in confirmation consumes it. The bearer token is application-specific. It is not a completed OAuth flow. MCP Apps inline rendering, one-click connection, and public deployment are not features of the frozen research version.

Implemented and evidenced: progress snapshots, full and partial recovery, deterministic date-level verification, scoped credentials, pending proposals, browser confirmation, atomic apply, fingerprint revalidation, and replay rejection. Evidenced once, with the limitations in the synthesis: one applied mathematics confirmation and one unverified push-up proposal.
