"""Research-only CP-SAT reference.

Binary variables assign a required or eligible occurrence to an eligible date.
The search does not call the Rule Planner and does not read a certificate.
"""

from __future__ import annotations

from datetime import date

from ortools.sat.python import cp_model

from .eligibility import information_decision, track_dates

WORKERS = 1
SEED = 1
LIMITS = {"F": 30.0, "P": 60.0, "lex": 30.0}
NATIVE = {
    cp_model.OPTIMAL: "OPTIMAL",
    cp_model.FEASIBLE: "FEASIBLE",
    cp_model.INFEASIBLE: "INFEASIBLE",
    cp_model.UNKNOWN: "UNKNOWN",
    cp_model.MODEL_INVALID: "MODEL_INVALID",
}


def solve_track(snapshot: dict, required: list[dict], constraints: dict, track: str, with_lex: bool) -> dict:
    decision = information_decision(track, snapshot, required, constraints)
    if not decision["model"]:
        return _unknown(track, decision["reason"])
    if decision["lowerBoundContradiction"]:
        solved = _contradiction(track)
        solved["domainReason"] = decision["reason"]
        return solved
    model, rows = _build(snapshot, required, decision, track, "coverage" if track == "P" else "none")
    solved = _run(model, required, rows, LIMITS[track], objective=track == "P")
    solved.update({"track": track, "domainReason": None, "lowerBoundContradiction": False, "variableCount": sum(len(row) for row in rows)})
    if with_lex and solved["status"] == "OPTIMAL":
        solved["lexicographic"] = _lexicographic(snapshot, required, decision, track, solved["objectiveValue"] if track == "P" else None)
    return solved


def _unknown(track: str, reason: str) -> dict:
    return {
        "track": track,
        "status": "UNKNOWN",
        "reason": "insufficient_information",
        "domainReason": reason,
        "nativeStatus": None,
        "objectiveValue": None,
        "bestBound": None,
        "assignments": None,
        "lowerBoundContradiction": False,
    }


def _contradiction(track: str) -> dict:
    model = cp_model.CpModel()
    model.add(0 == 1)
    solved = _run(model, [], [], LIMITS[track], objective=False)
    solved["lowerBoundContradiction"] = True
    if solved["status"] != "INFEASIBLE":
        solved["status"] = "MODEL_INVALID"
        solved["reason"] = "contradiction_was_not_proved"
    return solved


def _build(snapshot, required, decision, track, mode: str, coverage_target=None):
    model = cp_model.CpModel()
    by_step = {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}
    rows = []
    for index, item in enumerate(required):
        dates = track_dates(track, item, decision["openDates"], snapshot)
        if decision["view"]["kind"] != "UNRESTRICTED":
            limit = decision["view"]["limit"]
            known = decision["known"]
            duration = by_step[item["stepId"]]
            dates = [day for day in dates if known.get(day, 0) + duration <= limit]
        row = [(day, model.new_bool_var(f"x_{index}_{day}")) for day in dates]
        rows.append(row)
        chosen = [variable for _day, variable in row]
        if track == "F":
            if chosen:
                model.add(sum(chosen) == 1)
            else:
                model.add(0 == 1)
        elif chosen:
            model.add(sum(chosen) <= 1)
    _uniqueness(model, required, rows)
    if decision["view"]["kind"] != "UNRESTRICTED":
        _workload(model, required, rows, by_step, decision, track)
    if coverage_target is not None:
        model.add(sum(variable for row in rows for _day, variable in row) == int(coverage_target))
    if mode == "coverage":
        model.maximize(sum(variable for row in rows for _day, variable in row))
    elif mode == "quality":
        _quality(model, required, rows, by_step, decision, track)
    return model, rows


def _uniqueness(model, required, rows):
    grouped: dict[tuple[str, str], list] = {}
    for item, row in zip(required, rows):
        for day, variable in row:
            grouped.setdefault((item["stepId"], day), []).append(variable)
    for variables in grouped.values():
        if len(variables) > 1:
            model.add(sum(variables) <= 1)


def _workload(model, required, rows, by_step, decision, track):
    limit = decision["view"]["limit"]
    known = decision["known"]
    dates = set(decision["openDates"]) | set(known)
    for day in sorted(dates):
        terms, indicators = [], []
        for item, row in zip(required, rows):
            for candidate, variable in row:
                if candidate == day:
                    terms.append(by_step[item["stepId"]] * variable)
                    indicators.append(variable)
        existing = known.get(day, 0)
        if track == "P":
            if not indicators:
                continue
            used = model.new_bool_var(f"used_{day}")
            model.add(sum(indicators) >= 1).only_enforce_if(used)
            model.add(sum(indicators) == 0).only_enforce_if(used.negated())
            model.add(existing + sum(terms) <= limit).only_enforce_if(used)
        else:
            model.add(existing + sum(terms) <= limit)


def _quality(model, required, rows, by_step, decision, track):
    limit = decision["view"]["limit"]
    dates = decision["openDates"]
    known = decision["known"]
    bases = [limit - known.get(day, 0) for day in dates]
    upper = max([0, *bases])
    minimum = model.new_int_var(0, upper, "min_remaining")
    for day, base in zip(dates, bases):
        terms, indicators = [], []
        for item, row in zip(required, rows):
            for candidate, variable in row:
                if candidate == day:
                    terms.append(by_step[item["stepId"]] * variable)
                    indicators.append(variable)
        if track == "P":
            if not indicators:
                continue
            used = model.new_bool_var(f"q_{day}")
            model.add(sum(indicators) >= 1).only_enforce_if(used)
            model.add(sum(indicators) == 0).only_enforce_if(used.negated())
            model.add(minimum <= base - sum(terms) + (upper + 1) * (1 - used))
        else:
            model.add(minimum <= base - sum(terms))
    latest = model.new_int_var(0, max(len(dates) - 1, 0), "latest")
    position = {day: index for index, day in enumerate(dates)}
    any_assignment = False
    for _item, row in zip(required, rows):
        for day, variable in row:
            any_assignment = True
            model.add(latest >= position[day]).only_enforce_if(variable)
    if any_assignment:
        model.maximize(minimum * (len(dates) + 1) - latest)
    else:
        model.maximize(minimum)


def _lexicographic(snapshot, required, decision, track, coverage):
    if decision["view"]["kind"] == "UNRESTRICTED":
        return {"status": "UNDEFINED", "reason": "minimum_remaining_minutes_undefined"}
    model, rows = _build(snapshot, required, decision, track, "quality", coverage_target=coverage)
    solved = _run(model, required, rows, LIMITS["lex"], objective=True)
    solved["kind"] = "lexicographic-min-remaining-then-deadline-buffer"
    if solved["assignments"] is not None:
        solved["quality"] = quality_of(snapshot, required, decision, track, solved["assignments"])
    return solved


def quality_of(snapshot, required, decision, track, assignments):
    limit = decision["view"]["limit"]
    if limit is None:
        return {"minRemainingMinutes": None, "deadlineBufferDays": None}
    by_step = {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}
    added: dict[str, int] = {}
    latest = None
    for item in assignments:
        added[item["recoveryDate"]] = added.get(item["recoveryDate"], 0) + by_step[item["stepId"]]
        if latest is None or item["recoveryDate"] > latest:
            latest = item["recoveryDate"]
    dates = decision["openDates"] if track == "F" else sorted(added)
    remaining = None if not dates else min(limit - decision["known"].get(day, 0) - added.get(day, 0) for day in dates)
    deadline = snapshot["goal"].get("deadline")
    buffer = None if latest is None or not deadline else (date.fromisoformat(deadline) - date.fromisoformat(latest)).days
    return {"minRemainingMinutes": remaining, "deadlineBufferDays": buffer}


def _run(model, required, rows, limit: float, objective: bool) -> dict:
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = limit
    solver.parameters.num_search_workers = WORKERS
    solver.parameters.random_seed = SEED
    solver.parameters.log_search_progress = False
    native = NATIVE.get(solver.solve(model), "MODEL_INVALID")
    assignments = None
    if native in {"OPTIMAL", "FEASIBLE"}:
        assignments = []
        for item, row in zip(required, rows):
            selected = [day for day, variable in row if solver.boolean_value(variable)]
            if len(selected) > 1:
                raise RuntimeError("An item received more than one date.")
            if selected:
                assignments.append({"stepId": item["stepId"], "missedDate": item["missedDate"], "recoveryDate": selected[0]})
    return {
        "status": native,
        "reason": "time_limit" if native == "UNKNOWN" else None,
        "nativeStatus": native,
        "objectiveValue": int(round(solver.objective_value)) if objective and native in {"OPTIMAL", "FEASIBLE"} else None,
        "bestBound": int(round(solver.best_objective_bound)) if objective and native in {"OPTIMAL", "FEASIBLE"} else None,
        "solveTimeSeconds": solver.wall_time,
        "conflicts": _counter(solver, "num_conflicts"),
        "branches": _counter(solver, "num_branches"),
        "workers": WORKERS,
        "seed": SEED,
        "timeLimitSeconds": limit,
        "assignments": assignments,
    }


def _counter(solver, name: str):
    value = getattr(solver, name, None)
    if value is None:
        return None
    return int(value() if callable(value) else value)
