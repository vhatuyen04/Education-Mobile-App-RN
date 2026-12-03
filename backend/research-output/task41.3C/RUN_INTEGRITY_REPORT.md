# Task 41.3C run integrity

The five-trial design was completed. 100 scenario records exist for Rule A, for the product procedure, and for the Track P quality join. 500 trial files exist, all with `complete: true`. There is no duplicate trial identifier and no incomplete slot. Skipped model calls have an explicit reason: proved Rule infeasibility, a verified empty plan, or no assignment list on A and B. `SEARCH_FAILED` was not used as a skip, and it did not occur. `INSUFFICIENT_INFORMATION` did not skip B.

B and C share the trial identifier. A is the same deterministic rule result on every trial of a scenario. Best Verified A/B and Final Hybrid are derived from those stored candidates. Replay of parsing and date-level verification from the archived responses produced 1,143 comparisons and 0 mismatches. No additional model call was made for the replay.

Prompt scans of the 801 attempt files found no API key, no bearer token, no `originalPlans` content in a Direct LLM B request, and no stratum, certificate, or reference-optimum field. The successful response model identifier did not change. The output cap and the spending cap were not altered after results were seen. One physical timeout was kept. Six invalid responses were kept. Negative and partial model outcomes were kept.

Reference gaps are reported only where the frozen solver status supports an exact gap. `UNKNOWN` references have no exact gap. The two over-cap scenarios are scope rejections. `P3G-074` secondary quality remains unproved. Native solver status is null where no model was built.

`backend/src` has no uncommitted change. The Task 41.3B holdout and solver files were not rewritten. The quality solves are a separate directory. HEAD at execution was `f3395f29754d931ea4985004c628180903efe8b7`. The frozen implementation commit remains `de511961e91046a1948fc24d95f1199a70535ad6`.

The run is ready for descriptive use in Task 41.3D. It does not contain the hypothesis tests, the bootstrap intervals, or the Holm correction. Those belong to that next task.
