# Phase 3G dataset generation

Protocol version `41.3A-v1`. No amendment. The protocol freeze in `protocol-freeze.json` was written before any holdout file existed, and the generator refused to start unless those hashes still matched.

The holdout is a synthetic evaluation set. It is not a sample of goals written by users.

## Commands

The solver environment is outside the repository:

```text
py -3 -m venv C:\Users\hatuy\.cache\phase3g-ortools
C:\Users\hatuy\.cache\phase3g-ortools\Scripts\python.exe -m pip install ortools==9.14.6206
```

Generation was run from the repository root:

```text
$env:PYTHONDONTWRITEBYTECODE='1'
$env:PYTHONPATH='backend/research-output/task41.3B/py'
C:\Users\hatuy\.cache\phase3g-ortools\Scripts\python.exe -m phase3g.pipeline
```

The pipeline calls the frozen snapshot builder through `npx tsx`, with the working directory `backend/`. It materialises each specification, checks certificates with the frozen verifier, writes planner files and hidden reference files, solves both tracks, checks every returned candidate, enumerates the small instances, and writes `dataset-manifest.json`.

A second run is refused while `data/holdout` exists. The same materialiser was called again on the same specifications into `data/reproduction/`. The canonical JSON of the two materialised files is equal.

## Fixed inputs

| Item | Value |
|---|---|
| As-of date | 3 December 2026 |
| Master seed | `20261203` |
| Draw 0 | SHA-256 of the UTF-8 string `phase3g-v1\|{stratumId}\|{index}\|20261203` |
| Draw k > 0 | The same string with `\|draw\|{k}` appended |
| Random source | That digest only |
| Holdout size | 100 |
| Development fixtures | 12, built by hand |

Every accepted cell used draw 0. The rejection log contains zero rows, so the redraw formula was not exercised.

Identifiers `P3G-001` through `P3G-100` are assigned by sorting stratum identifier and then index. That order is fixed by the protocol. It is not a performance ranking.

## Allocation

The quotas are the values in `protocol-config.json`. They were not redistributed.

| Stratum | n | Identifiers | Construction intention |
|---|---:|---|---|
| E01 | 4 | P3G-001–004 | Empty required set |
| F01 | 8 | P3G-005–012 | Feasible, small, loose capacity |
| F02 | 6 | P3G-013–018 | Feasible, small, tight capacity |
| F03 | 8 | P3G-019–026 | Feasible, 6–20 required, horizon 15–60 days |
| F04 | 4 | P3G-027–030 | Feasible, 21–40 required |
| F05 | 4 | P3G-031–034 | Feasible, horizon 61–180 days |
| F06 | 4 | P3G-035–038 | Deadline within 7 days; indexes 0 and 1 place one recovery on the deadline |
| F07 | 4 | P3G-039–042 | Blocked civil date and blocked weekday |
| F08 | 4 | P3G-043–046 | Existing occupancy that fits alone and does not fit with the recovery |
| F09 | 6 | P3G-047–052 | At least two recurrence families |
| I01 | 6 | P3G-053–058 | Same-step dates fewer than the misses of one step |
| I02 | 4 | P3G-059–062 | Workload infeasibility |
| I03 | 4 | P3G-063–066 | Counting infeasibility with 28, 32, 40, or 48 required items |
| P01 | 6 | P3G-067–072 | Product partial opportunity |
| P02 | 2 | P3G-073–074 | 112 and 126 product-eligible misses |
| U01 | 4 | P3G-075–078 | Missing duration |
| U02 | 3 | P3G-079–081 | Missing daily limit |
| U03 | 3 | P3G-082–084 | Availability null |
| U04 | 3 | P3G-085–087 | A step without a definite schedule |
| U05 | 3 | P3G-088–090 | Explicit unrestricted workload |
| X01 | 4 | P3G-091–094 | Same-step uniqueness binds |
| X02 | 3 | P3G-095–097 | Monthly recurrence |
| X03 | 3 | P3G-098–100 | Custom recurrence |

The family totals are 48 intended-feasible, 14 intended-infeasible, 8 partial or over-cap, 16 insufficient-information or unrestricted, 4 empty, and 10 uniqueness, monthly, or custom scenarios.

Semantic titles are drawn from study, language learning, technical practice, reading, fitness, professional work, and personal administration. The title does not enter the pattern key or the solver.

## What the generator may change

The index selects the structural template. Draw 0 selects the cosmetic domain. A rejected draw would add five minutes to each numeric duration and would change the domain. No draw was rejected.

Loose capacity uses a daily limit that is a multiple of the activity duration, so sharing a day remains possible. Tight capacity in F02 sets the limit equal to the duration. F08 sets the existing occupancy equal to the duration and the limit equal to the duration plus half that duration, rounded down, with a minimum addition of one minute. The occupied date therefore fits by itself, and the same date cannot also take the recovery.

I03 is infeasible by counting: a daily step contributes more misses than the horizon has dates. The Rule Planner was not run to observe whether its 256-node search stops. That observation belongs to the later comparative run.

## Files

Planner inputs are `data/holdout/planner/P3G-001.json` through `P3G-100.json`, and `data/fixtures/planner/DEV-01.json` through `DEV-12.json`.

Hidden records are the matching files under `data/holdout/reference/` and `data/fixtures/reference/`. Generation specifications, including certificates and counting arguments, remain in `data/generation/specs.json`. Planner runners do not open those directories.

Each planner file contains the snapshot, the Track F required list with `workloadScope` `all_dates`, and the Track P eligible list with `workloadScope` `recovery_dates`. When the product eligible count exceeds 100, the eligible list is omitted and `scopeRejected` is true. The solver is not given a truncated prefix.
