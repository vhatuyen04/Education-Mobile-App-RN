# Task 41.3C preflight validation

Protocol version `41.3A-v1`. Dataset manifest SHA-256 `7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52`. The holdout was not regenerated.

## Freeze integrity

The protocol files, frozen production sources, dataset manifest, and Task 41.3B code hashes were compared with the bytes on disk before any paid call. The comparison found no mismatch. The holdout contains `P3G-001` through `P3G-100`. The development fixtures are `DEV-01` through `DEV-12`. Rebuilding the generation specifications from master seed `20261203` and draw 0 reproduced the stored specification file exactly, 112 records, in an isolated comparison. The frozen holdout directory was not overwritten.

OR-Tools `9.14.6206` is installed in `C:\Users\hatuy\.cache\phase3g-ortools` with Python 3.13.5. It is not a production dependency. The published version string `9.14.4572` does not exist; the protocol left the installed version to be recorded, and `9.14.6206` is that record.

`backend/src` was not modified. Historical research outputs were not overwritten. `P3G-074` retains its frozen Track F result: primary coverage `OPTIMAL` at 126 occurrences, secondary quality `FEASIBLE` with objective 2874 and bound 3060. That budget was not increased.

## Track F and Track P

The two references answer different contracts. The per-scenario facts are in `data/contract-comparison.json`.

| Contract | Track F | Track P |
|---|---|---|
| Decision | Every required occurrence is assigned once | Each eligible occurrence is assigned at most once |
| Objective | Feasibility of the full set | Maximum assigned count |
| Workload | `all_dates` | `recovery_dates` |
| Same-step dates removed | `DONE` dates only | Every date the original step occupies |
| Load of the required step | TODO and FUTURE load is dropped, because a full plan edits that step | TODO, FUTURE, and DONE load remains, because product recovery uses a shadow step |
| Scope | The declared required set | At most 100 selected misses, 14-day lookback, horizon constant 366 |

Across the 100 holdout scenarios the Track F required set sums to 859 occurrences and the Track P eligible set sums to 879. Proved Track F coverage sums to 624. Proved Track P coverage sums to 91. The mutually exclusive classification is:

| Class | Scenarios | Example |
|---|---:|---|
| Same proved coverage | 24 | `P3G-001` |
| Product occupancy leaves no date | 32 | `P3G-019` |
| Product optimum below Track F | 26 | `P3G-047` |
| Required sets differ | 3 | `P3G-064` |
| Product scope above 100 | 2 | `P3G-073`, `P3G-074` |
| Insufficient information | 13 | `P3G-075` |

`P3G-019` is a daily step. Track F can place a recovery on a future date because the full plan edits that step. Track P keeps the original future occurrence, so the same date is already occupied and the product date list is empty. That is the main source of the 624 versus 91 difference. It is the frozen occupancy rule, not a missing date in the encoder.

The required sets themselves differ on five scenarios. Three are the `I03` cases, classified above as required-set differences. The other two are `P3G-073` and `P3G-074`, classified first as scope rejections. Their eligible counts are 112 and 126. They were not truncated to 100, and no optimum is claimed for a truncated instance.

The Task 41.3B exhaustive oracle agreed with the encoder on the small instances it covered. A verifier-accepted CP-SAT assignment shows that the candidate is sound. It does not, by itself, show that every valid assignment was encoded. No material encoding error was found, so the comparative evaluation proceeded. The dataset and the frozen references were not changed.

## Verdicts and reference status

Primary recovery metrics use the date verdict. Replay of the archived plans found `TIME_CONFLICT` unevaluated on every reconstructed plan, because the plans do not carry start times. The combined verdict is therefore not evidence of clock-time freedom. Domain information, native solver status, feasibility, coverage proof, date verdict, combined verdict, and quality status are stored as separate fields. An unbuilt model is not recorded as a solver timeout.

## Model and price

On 3 December 2026, `GET /v1/models/gpt-4o-mini-2024-07-18` returned HTTP 200 and the same model identifier. The official model page lists input USD 0.15 per million tokens, cached input USD 0.075 per million, and output USD 0.60 per million. No additional charge was identified. The card matches the accepted envelope of USD 7.20, so the protocol version was not amended. The key was not archived.

The frozen call configuration was temperature 0, JSON object mode, 2,000 output tokens, a 45-second timeout, and no provider seed. Concurrency was two provider requests. A persistent HTTP 429 would have reduced it to one. None occurred.
