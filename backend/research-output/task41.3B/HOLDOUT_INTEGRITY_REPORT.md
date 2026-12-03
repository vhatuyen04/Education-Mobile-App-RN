# Holdout integrity

## Separation of inputs and references

Planner files and reference files are different directories.

A planner file contains the snapshot, the track constraints, the Track F required list, and, when the product scope accepts it, the product eligible list. The leakage audit walks every key in all 100 holdout planner files and all 12 development planner files. It rejects a file that contains a stratum identifier, an intention, a certificate, a counting argument, a pattern key, a structural key, an expected result, a product witness, a seed, a draw, a justification, or an optimal-coverage field. The audit found none of those keys.

The reference file and `data/generation/specs.json` hold the stratum, the construction intention, the certificate, and the counting argument. Solver outputs, including assignments, are in `data/solver/`. A planning runner does not open those paths. `runner_foundations.py` repeats the key check when a planner file is loaded, and its reference loader is a separate function.

## What an identifier still reveals

`P3G-001` through `P3G-100` follow stratum order because the protocol assigns identifiers that way. A reader who also has the allocation table can infer the stratum from the number. The frozen prompt includes `scenarioId`, and the snapshot goal identifier is the same value. Removing it would change the frozen prompt input, so the identifier stays in the planner file.

The allocation table, this report, and the reference directory must not be added to a model prompt. The identifier alone does not state a feasibility label. The stratum name and the intended class are absent from the payload.

## Deduplication

The structural key is the canonical JSON of recurrence family in step-identifier order, the duration multiset, the Track F required count, the horizon length, the daily limit or its absence, and the availability kind. Dates and titles are excluded. The pattern key adds the stratum family.

A new cell is rejected when its structural key matches a Phase 3E task, a Phase 3F task, a development fixture, or another accepted cell, including a cell from a different stratum family. It is also rejected when its pattern key matches another accepted cell. Phase 3E and Phase 3F are the Task 37 cases C01–C42. The historical files were read and were not modified.

The generator allows 50 draws. Draw 0 was accepted for every cell. `data/generation/rejections.json` is an empty list. No matched pair was retained as an intentional dependent variant.

## Limits of the overlap check

The key detects a renamed goal and a pure date shift of the same recurrence family, duration multiset, size, horizon, limit, and availability kind. It does not prove that two scenarios are semantically independent, and it does not detect every partial overlap of constraints. Titles are ignored, so a shared title would not be a collision. The dataset remains a previously unused synthetic holdout. It is not an independently sampled set of real user goals.

## Labels

Construction intentions stay in the reference records. Independently established labels stay in the solver records. Intended-feasible cells that carried a verifier-accepted certificate are solver `OPTIMAL`. Intended-infeasible cells are solver `INFEASIBLE`. Insufficient-information cells remain `UNKNOWN`. Over-cap cells remain `PRODUCT_SCOPE_REJECTED` on Track P. No intended label was edited after a solver result.

Track F and Track P counts are stored on separate objects. They are not added into one coverage statistic.
