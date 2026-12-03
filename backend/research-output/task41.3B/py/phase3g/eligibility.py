"""Independent eligibility and workload facts for the reference model.

This module does not call the Rule Planner and does not import OR-Tools.
Date eligibility follows the frozen contracts:

Track F blocks a same-step date only when that date is already DONE.
That is the historical research contract in `preservedByStep`.

Track P also blocks every date the original step already occupies.
That is the product `occupiedByStep` contract in `recoveryPlanner`.
"""

from __future__ import annotations

from .common import iso, parse, span, sun0

UNRESTRICTED = "UNRESTRICTED"


def constraint_view(constraints: dict) -> dict:
    has_limit = "dailyWorkloadLimitMinutes" in constraints
    stated = constraints.get("dailyWorkloadLimitMinutes") if has_limit else None
    if "availability" not in constraints:
        mode, availability = "omit", None
    elif constraints["availability"] is None:
        mode, availability = "null", None
    else:
        mode, availability = "value", constraints["availability"]
    workload = None if availability is None else availability.get("workload")
    if workload and workload.get("status") == "LIMITED":
        cap = workload.get("minutes")
        limit = cap if stated is None else min(stated, cap)
        kind = "limited"
    elif stated is None and workload and workload.get("status") == "UNRESTRICTED":
        limit, kind = None, UNRESTRICTED
    elif stated is None:
        limit, kind = None, "missing"
    else:
        limit, kind = stated, "limited"
    return {"mode": mode, "availability": availability, "limit": limit, "kind": kind, "stated": stated}


def open_dates(as_of: str, deadline: str | None, view: dict) -> list[str] | None:
    if view["mode"] == "null" or deadline is None:
        return None
    if parse(deadline) < parse(as_of):
        return []
    dates = [iso(day) for day in span(parse(as_of), parse(deadline))]
    availability = view["availability"]
    if view["mode"] == "omit" or availability is None:
        return dates
    blocked = set(availability.get("unavailableDates") or [])
    weekdays = set(availability.get("unavailableWeekdays") or [])
    return [day for day in dates if day not in blocked and sun0(parse(day)) not in weekdays]


def schedule_known(snapshot: dict) -> bool:
    return all(step.get("occurrenceStatus") == "scheduled" for step in snapshot["steps"])


def durations(snapshot: dict) -> dict[str, int | None]:
    return {step["id"]: step.get("taskDurationMinutes") for step in snapshot["steps"]}


def occupied_dates(snapshot: dict) -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    rows = [
        *snapshot.get("occurrences", []),
        *snapshot.get("unscheduledCompletions", []),
        *snapshot.get("completionsOutsideWindow", []),
    ]
    for row in rows:
        found.setdefault(row["stepId"], set()).add(row["date"])
    return found


def done_dates(snapshot: dict) -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for row in snapshot.get("occurrences", []):
        if row["status"] == "DONE":
            found.setdefault(row["stepId"], set()).add(row["date"])
    return found


def track_dates(track: str, item: dict, opened: list[str], snapshot: dict) -> list[str]:
    if track == "F":
        blocked = done_dates(snapshot).get(item["stepId"], set())
    else:
        blocked = occupied_dates(snapshot).get(item["stepId"], set())
    return [day for day in opened if day not in blocked]


def existing_minutes(track: str, snapshot: dict, required_steps: set[str]) -> tuple[dict[str, int], dict[str, int], bool]:
    """Return known minutes, unknown activity counts, and whether any unknown duration is relevant.

    Track F drops TODO and FUTURE load for a required step, because a full plan edits that step.
    Track P keeps original TODO, FUTURE, and DONE load, because product recovery uses a shadow step.
    """
    known: dict[str, int] = {}
    unknown: dict[str, int] = {}
    by_step = durations(snapshot)
    relevant_unknown = False
    for row in snapshot.get("occurrences", []):
        status = row["status"]
        if status == "MISSED":
            continue
        step_id = row["stepId"]
        if track == "F" and step_id in required_steps and status != "DONE":
            continue
        if status not in {"DONE", "TODO", "FUTURE"}:
            continue
        minutes = by_step.get(step_id)
        if minutes is None:
            unknown[row["date"]] = unknown.get(row["date"], 0) + 1
            relevant_unknown = True
        else:
            known[row["date"]] = known.get(row["date"], 0) + minutes
    for step_id in required_steps:
        if by_step.get(step_id) is None:
            relevant_unknown = True
    return known, unknown, relevant_unknown


def information_decision(track: str, snapshot: dict, required: list[dict], constraints: dict) -> dict:
    view = constraint_view(constraints)
    if not schedule_known(snapshot):
        return {"model": False, "reason": "ambiguous_schedule"}
    if view["mode"] == "null":
        return {"model": False, "reason": "unspecified_availability"}
    if snapshot["goal"].get("deadline") is None:
        return {"model": False, "reason": "missing_deadline"}
    opened = open_dates(snapshot["asOf"], snapshot["goal"]["deadline"], view)
    if opened is None:
        return {"model": False, "reason": "unspecified_availability"}
    if view["kind"] == "missing":
        return {"model": False, "reason": "missing_daily_workload_limit"}
    required_steps = {item["stepId"] for item in required}
    known, unknown, relevant_unknown = existing_minutes(track, snapshot, required_steps)
    if view["kind"] == UNRESTRICTED:
        return {
            "model": True,
            "reason": None,
            "view": view,
            "openDates": opened,
            "known": known,
            "unknown": unknown,
            "lowerBoundContradiction": False,
        }
    limit = view["limit"]
    contradiction = _lower_bound_contradiction(track, required, opened, snapshot, known, unknown, limit)
    if relevant_unknown and not contradiction:
        return {"model": False, "reason": "missing_duration"}
    return {
        "model": True,
        "reason": "lower_bound_overload" if contradiction else None,
        "view": view,
        "openDates": opened,
        "known": known,
        "unknown": unknown,
        "lowerBoundContradiction": contradiction,
    }


def _lower_bound_contradiction(track, required, opened, snapshot, known, unknown, limit) -> bool:
    by_step = durations(snapshot)
    unavoidable = {day: known.get(day, 0) + unknown.get(day, 0) for day in set(known) | set(unknown)}
    if track == "F" and any(minutes > limit for minutes in unavoidable.values()):
        return True
    for item in required:
        duration = by_step.get(item["stepId"])
        lower = 1 if duration is None else duration
        if lower > limit:
            if track == "F":
                return True
    return False
