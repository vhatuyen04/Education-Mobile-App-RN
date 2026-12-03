"""Exhaustive oracle for small instances.

The search is a direct product over eligible dates. It does not import the
CP-SAT model. Eligible dates come from the shared preprocessor; the feasibility
test below is separate arithmetic.
"""

from __future__ import annotations

from itertools import product

from .eligibility import information_decision, track_dates


def enumerate_instance(snapshot: dict, required: list[dict], constraints: dict, track: str, limit_items=4, limit_dates=6) -> dict:
    decision = information_decision(track, snapshot, required, constraints)
    if not decision["model"]:
        return {"status": "UNKNOWN", "reason": "insufficient_information", "domainReason": decision["reason"]}
    if decision["lowerBoundContradiction"]:
        return {"status": "INFEASIBLE", "reason": "lower_bound_overload", "fullAssignments": 0, "maximumCoverage": 0 if track == "P" else None}
    domains = [track_dates(track, item, decision["openDates"], snapshot) for item in required]
    if decision["view"]["kind"] != "UNRESTRICTED":
        limit = decision["view"]["limit"]
        known = decision["known"]
        durations = {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}
        domains = [[day for day in dates if known.get(day, 0) + durations[item["stepId"]] <= limit] for item, dates in zip(required, domains)]
    width = max((len(dates) for dates in domains), default=0)
    if len(required) > limit_items or width > limit_dates:
        return {"status": "NOT_ENUMERATED", "reason": "search_space_above_hand_check_limit", "items": len(required), "dates": width}
    if track == "F" and any(not dates for dates in domains):
        return {"status": "INFEASIBLE", "fullAssignments": 0, "maximumCoverage": None, "reason": "item_without_a_date"}
    full = 0
    best = 0
    best_quality = None
    choices = [[None, *dates] for dates in domains] if track == "P" else domains
    for picks in product(*choices) if choices else [()]:
        assignment = []
        for item, day in zip(required, picks):
            if day is not None:
                assignment.append({"stepId": item["stepId"], "missedDate": item["missedDate"], "recoveryDate": day})
        if not _feasible(assignment, decision, track, snapshot):
            continue
        coverage = len(required) if track == "F" else len(assignment)
        if track == "F":
            full += 1
        if coverage > best:
            best = coverage
            best_quality = _quality(assignment, decision, track, snapshot)
        elif coverage == best:
            best_quality = _better(best_quality, _quality(assignment, decision, track, snapshot))
    status = "OPTIMAL" if track == "P" or full else "INFEASIBLE"
    return {
        "status": status,
        "fullAssignments": full if track == "F" else None,
        "maximumCoverage": len(required) if track == "F" and full else (0 if track == "F" else best),
        "quality": best_quality,
        "reason": None,
    }


def _feasible(assignment, decision, track, snapshot) -> bool:
    seen = set()
    for item in assignment:
        key = (item["stepId"], item["recoveryDate"])
        if key in seen:
            return False
        seen.add(key)
    if decision["view"]["kind"] == "UNRESTRICTED":
        return True
    limit = decision["view"]["limit"]
    durations = {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}
    added: dict[str, int] = {}
    for item in assignment:
        added[item["recoveryDate"]] = added.get(item["recoveryDate"], 0) + durations[item["stepId"]]
    known = decision["known"]
    dates = set(known) | set(decision["openDates"]) if track == "F" else set(added)
    for day in dates:
        load = known.get(day, 0) + added.get(day, 0)
        if track == "P" and day not in added:
            continue
        if load > limit:
            return False
    return True


def _quality(assignment, decision, track, snapshot):
    if decision["view"]["kind"] == "UNRESTRICTED":
        return {"minRemainingMinutes": None, "deadlineBufferDays": None}
    durations = {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}
    added: dict[str, int] = {}
    latest = None
    for item in assignment:
        added[item["recoveryDate"]] = added.get(item["recoveryDate"], 0) + durations[item["stepId"]]
        if latest is None or item["recoveryDate"] > latest:
            latest = item["recoveryDate"]
    limit = decision["view"]["limit"]
    dates = decision["openDates"] if track == "F" else sorted(added)
    remaining = None if not dates else min(limit - decision["known"].get(day, 0) - added.get(day, 0) for day in dates)
    deadline = snapshot["goal"].get("deadline")
    from datetime import date
    buffer = None if latest is None or not deadline else (date.fromisoformat(deadline) - date.fromisoformat(latest)).days
    return {"minRemainingMinutes": remaining, "deadlineBufferDays": buffer}


def _better(current, candidate):
    if candidate is None:
        return current
    if current is None:
        return candidate
    for key in ("minRemainingMinutes", "deadlineBufferDays"):
        left, right = current.get(key), candidate.get(key)
        if left is None or right is None:
            continue
        if right > left:
            return candidate
        if right < left:
            return current
    return current
