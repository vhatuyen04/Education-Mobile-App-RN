# Task 41.3C runner validation

`src/mockValidate.ts` exercised the 12 development fixtures and mocked provider responses. The archived result is `data/mock-validation.json`. The failure list is empty.

## Development fixtures

| Fixture | Rule, `all_dates` | Product, `recovery_dates` |
|---|---|---|
| DEV-01 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 1 |
| DEV-02 | `INFEASIBLE` | `INFEASIBLE`, 0 |
| DEV-03 | `INFEASIBLE` | `INFEASIBLE`, 0 |
| DEV-04 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 2 |
| DEV-05 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 1 |
| DEV-06 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 1 |
| DEV-07 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 1 |
| DEV-08 | `INSUFFICIENT_INFORMATION` | `INSUFFICIENT_INFORMATION` |
| DEV-09 | `INSUFFICIENT_INFORMATION` | `INSUFFICIENT_INFORMATION` |
| DEV-10 | `PLAN_GENERATED`, date `PASS` | `FULL_RECOVERY`, 1 |
| DEV-11 | `INFEASIBLE` | `PARTIAL_RECOVERY`, 2 |
| DEV-12 | `INFEASIBLE` | `FULL_RECOVERY`, 1 |

DEV-11 and DEV-12 are the contract split: the same snapshot is infeasible under full recovery and recoverable under the product occupancy rule. DEV-03 uses the frozen one-item rule, so a proved infeasible probe is `INFEASIBLE`.

## Mocked provider behaviour

The mock confirmed the pinned model, temperature 0, JSON object mode, a 2,000-token cap, and the absence of a provider seed. The Direct LLM request did not contain `originalPlans` or `stratumId`. The consolidation request contained the frozen consolidation instruction and the original candidates. A verified empty plan and a proved Rule `INFEASIBLE` made no provider call. Missing information on DEV-08 still called B.

Invalid JSON and a schema failure stayed `invalid_response` and were not retried. HTTP 400 was not retried. HTTP 429 and a timeout each used the three-attempt budget inside one logical slot. A response with no usage field was charged the reservation and labelled `reservation_because_usage_missing`. The spending cap refused a further call. A second exclusive create of the same trial file was refused.

No holdout response was used to change a prompt, a budget, or a planner.
