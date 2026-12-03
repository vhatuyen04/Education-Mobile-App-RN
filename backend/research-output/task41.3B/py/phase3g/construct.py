"""Deterministic constructors for the 100 holdout cells.

Index fixes the stratum shape. The seed chooses only the semantic domain.
A rejected draw increases duration by five minutes, which changes the pattern
key while preserving the stratum bounds. Draw 0 is the base shape.
"""

from __future__ import annotations

from collections import defaultdict

from .common import (
    ASOF,
    CREATED,
    DOMAINS,
    PAST,
    Stream,
    add,
    availability_kind,
    deadline_for,
    family_of_spec,
    horizon_days,
    iso,
    parse,
    pattern_parts,
    scenario_seed,
    span,
    sun0,
)

QUOTAS = {
    "F01": 8, "F02": 6, "F03": 8, "F04": 4, "F05": 4, "F06": 4, "F07": 4, "F08": 4, "F09": 6,
    "I01": 6, "I02": 4, "I03": 4, "P01": 6, "P02": 2,
    "U01": 4, "U02": 3, "U03": 3, "U04": 3, "U05": 3,
    "E01": 4, "X01": 4, "X02": 3, "X03": 3,
}


def _step(step_id: str, order: int, text: str, repeat, duration, due=None, days=None, month_day=None, custom=None, created=None):
    step = {
        "id": step_id,
        "order": order,
        "text": text,
        "description": None,
        "dueAt": iso(due) if due else None,
        "repeat": repeat,
        "repeatDay": None,
        "repeatMonth": None,
        "durationMinutes": duration,
        "createdAt": iso(created) if created else iso(CREATED),
    }
    if days:
        ordered = sorted(days)
        step["repeatDay"] = ordered[0]
        if len(ordered) > 1:
            step["repeatDays"] = ordered
    if month_day is not None:
        step["repeatDay"] = month_day
    if custom is not None:
        step["customDates"] = [iso(day) for day in custom]
    return step


def _availability(limit, workload="LIMITED", weekdays=(), dates=()):
    if workload == "LIMITED":
        load = {"status": "LIMITED", "minutes": limit}
    elif workload == "UNRESTRICTED":
        load = {"status": "UNRESTRICTED"}
    else:
        load = {"status": "UNSPECIFIED"}
    return {
        "unavailableWeekdays": list(weekdays),
        "unavailableDates": [iso(day) for day in dates],
        "workload": load,
    }


def _split(days: list, keep: int):
    if keep > len(days):
        raise ValueError(f"need {keep} dates, have {len(days)}")
    return days[-keep:], days[:-keep]


def _items(step_id: str, misses, duration: int):
    return [{"stepId": step_id, "missedDate": iso(day), "duration": duration} for day in misses]


def _pack(items, dates, limit: int, base: dict[str, int], pin=None):
    load = {iso(day): base.get(iso(day), 0) for day in dates}
    used = defaultdict(set)
    pending = list(items)
    placed = []

    def place(item, day):
        key = iso(day)
        if key not in load or key in used[item["stepId"]] or load[key] + item["duration"] > limit:
            return False
        load[key] += item["duration"]
        used[item["stepId"]].add(key)
        placed.append({"stepId": item["stepId"], "missedDate": item["missedDate"], "recoveryDate": key})
        return True

    if pin is not None:
        if not place(pending.pop(0), pin):
            raise RuntimeError("The pinned deadline date cannot take the first recovery.")
    for item in pending:
        if not any(place(item, day) for day in dates):
            raise RuntimeError(f"No date fits {item['stepId']} on {item['missedDate']}.")
    return placed


def _open(horizon: int, weekdays=(), blocked=()):
    return [day for day in span(ASOF, deadline_for(horizon)) if sun0(day) not in set(weekdays) and day not in set(blocked)]


def _weekly_past(days):
    chosen = set(days)
    return [day for day in PAST if sun0(day) in chosen]


def _domain(index: int, stream: Stream):
    name, texts = DOMAINS[(index + stream.integer(0, 6)) % len(DOMAINS)]
    return name, texts


def _base(stratum, index, draw, stream, horizon, steps, completions, required, limit, availability, mode, certificate, argument, intention, witness=None, omit_limit=False):
    title, _texts = _domain(index, stream)
    deadline = deadline_for(horizon)
    kind = availability_kind(mode, availability)
    daily = None if omit_limit or limit is None else limit
    parts = pattern_parts(steps, len(required), horizon_days(deadline), daily, kind)
    return {
        "stratumId": stratum,
        "stratumIndex": index,
        "draw": draw,
        "seed": scenario_seed(stratum, index, draw).hex(),
        "domain": title,
        "asOf": iso(ASOF),
        "pastHorizonDays": 14,
        "futureHorizonDays": 365,
        "goal": {
            "title": title,
            "createdAt": iso(CREATED),
            "deadline": iso(deadline),
            "completed": False,
            "failedAt": None,
        },
        "steps": steps,
        "completions": completions,
        "required": required,
        "availabilityMode": mode,
        "availability": availability,
        "dailyWorkloadLimitMinutes": daily,
        "omitDailyLimit": omit_limit,
        "certificate": certificate,
        "trackPWitness": witness,
        "countingArgument": argument,
        "intention": intention,
        "pattern": {**parts, "stratumFamily": stratum[0]},
        "structural": parts,
    }


def _duration(base: int, draw: int) -> int:
    return base + 5 * draw


def build_cell(stratum: str, index: int, draw: int):
    stream = Stream(scenario_seed(stratum, index, draw))
    builder = BUILDERS[stratum]
    return builder(index, draw, stream)


def _texts(stream_index_unused, texts, count):
    return [texts[i % len(texts)] for i in range(count)]


def _weekly_case(index, draw, stream, count, horizon, duration, limit, weekdays=(1, 3, 4), blocked_weekdays=(), blocked_dates=(), pin=False, extra_steps=None, base_load=None, intention="feasible-full"):
    title, texts = _domain(index, stream)
    duration = _duration(duration, draw)
    if limit != duration:
        limit = _duration(limit, draw) if limit != duration else limit
    # Keep a stated multiple when the caller passed a loose limit derived from the base duration.
    past = _weekly_past(weekdays)
    misses, done = _split(past, count)
    steps = [_step("s-weekly", 0, texts[0], "weekly", duration, days=weekdays)]
    completions = [{"stepId": "s-weekly", "date": iso(day)} for day in done]
    if extra_steps:
        steps.extend(extra_steps)
    opened = _open(horizon, blocked_weekdays, blocked_dates)
    items = _items("s-weekly", misses, duration)
    certificate = _pack(items, opened, limit, base_load or {}, deadline_for(horizon) if pin else None)
    availability = _availability(limit, weekdays=blocked_weekdays, dates=blocked_dates)
    return _base(
        "F-placeholder", index, draw, stream, horizon, steps, completions,
        [{"stepId": item["stepId"], "missedDate": item["missedDate"]} for item in items],
        limit, availability, "value", certificate,
        "A constructed assignment places every required miss on a distinct open date within the daily limit.",
        intention, witness=certificate,
    )


def f01(index, draw, stream):
    counts = [1, 2, 3, 4, 5, 3, 2, 4]
    horizons = [6, 8, 10, 12, 14, 7, 9, 11]
    durations = [20, 25, 30, 35, 40, 15, 45, 50]
    count, horizon, duration = counts[index], horizons[index], _duration(durations[index], draw)
    limit = duration * 4
    days = (4,) if count <= 2 else (1, 4) if count <= 4 else (1, 3, 4)
    spec = _weekly_shape("F01", index, draw, stream, count, horizon, duration, limit, days)
    spec["countingArgument"] = "Loose capacity: the daily limit is four times one recovery duration, and the horizon has a date for every same-step miss."
    return spec


def _weekly_shape(stratum, index, draw, stream, count, horizon, duration, limit, days, blocked_weekdays=(), blocked_dates=(), pin=False, extras=None, completions_extra=None, base_load=None, argument="", intention="feasible-full", witness_mode="none"):
    _title, texts = _domain(index, stream)
    past = _weekly_past(days)
    misses, done = _split(past, count)
    steps = [_step("s-weekly", 0, texts[0], "weekly", duration, days=days)]
    completions = [{"stepId": "s-weekly", "date": iso(day)} for day in done]
    if extras:
        steps.extend(extras)
    if completions_extra:
        completions.extend(completions_extra)
    opened = _open(horizon, blocked_weekdays, blocked_dates)
    items = _items("s-weekly", misses, duration)
    certificate = _pack(items, opened, limit, base_load or {}, deadline_for(horizon) if pin else None)
    availability = _availability(limit, weekdays=blocked_weekdays, dates=blocked_dates)
    required = [{"stepId": item["stepId"], "missedDate": item["missedDate"]} for item in items]
    spec = _base(stratum, index, draw, stream, horizon, steps, completions, required, limit, availability, "value", certificate, argument, intention, witness=certificate if witness_mode == "certificate" else None)
    return spec


def f02(index, draw, stream):
    counts = [1, 2, 3, 4, 5, 3]
    horizons = [4, 6, 8, 10, 12, 14]
    durations = [30, 35, 40, 45, 50, 25]
    duration = _duration(durations[index], draw)
    spec = _weekly_shape("F02", index, draw, stream, counts[index], horizons[index], duration, duration, (1, 3, 4))
    spec["countingArgument"] = "Tight capacity: the daily limit equals one recovery duration, so same-day sharing is impossible, and the open dates are still enough."
    return spec


def _daily_bundle(stratum, index, draw, stream, groups, horizon, duration, limit, argument, intention="feasible-full", extras=None, extra_completions=None, base_load=None, weekdays=(), blocked=(), pin=False):
    _title, texts = _domain(index, stream)
    steps, completions, items = [], [], []
    for offset, count in enumerate(groups):
        misses, done = _split(PAST, count)
        step_id = f"s-daily-{offset + 1}"
        steps.append(_step(step_id, offset, texts[offset % len(texts)], "daily", duration))
        completions.extend({"stepId": step_id, "date": iso(day)} for day in done)
        items.extend(_items(step_id, misses, duration))
    if extras:
        steps.extend(extras)
    if extra_completions:
        completions.extend(extra_completions)
    opened = _open(horizon, weekdays, blocked)
    certificate = _pack(items, opened, limit, base_load or {}, deadline_for(horizon) if pin else None)
    availability = _availability(limit, weekdays=weekdays, dates=blocked)
    required = [{"stepId": item["stepId"], "missedDate": item["missedDate"]} for item in items]
    return _base(stratum, index, draw, stream, horizon, steps, completions, required, limit, availability, "value", certificate, argument, intention, witness=None)


def f03(index, draw, stream):
    counts = [6, 8, 10, 12, 14, 16, 18, 20]
    horizons = [15, 18, 22, 28, 36, 44, 52, 60]
    durations = [20, 25, 30, 20, 25, 30, 35, 40]
    count = counts[index]
    duration = _duration(durations[index], draw)
    groups = [count] if count <= 14 else [14, count - 14]
    return _daily_bundle("F03", index, draw, stream, groups, horizons[index], duration, duration * 6,
                         "The horizon covers every same-step miss and the daily limit can hold the steps that share a date.")


def f04(index, draw, stream):
    counts = [21, 28, 35, 40]
    horizons = [24, 30, 36, 40]
    durations = [20, 25, 30, 15]
    count = counts[index]
    groups = []
    remaining = count
    while remaining:
        groups.append(min(14, remaining))
        remaining -= groups[-1]
    duration = _duration(durations[index], draw)
    return _daily_bundle("F04", index, draw, stream, groups, horizons[index], duration, duration * len(groups),
                         "Several daily steps supply more than 20 misses. Each step has a distinct date, and shared dates stay within the limit.")


def f05(index, draw, stream):
    counts = [2, 3, 4, 5]
    horizons = [61, 90, 120, 180]
    durations = [20, 30, 25, 40]
    duration = _duration(durations[index], draw)
    return _daily_bundle("F05", index, draw, stream, [counts[index]], horizons[index], duration, duration * 4,
                         "The recovery horizon is longer than 60 days and the daily limit is loose relative to one recovery.")


def f06(index, draw, stream):
    counts = [1, 2, 2, 3]
    horizons = [3, 5, 7, 8]
    durations = [20, 30, 25, 35]
    duration = _duration(durations[index], draw)
    spec = _daily_bundle("F06", index, draw, stream, [counts[index]], horizons[index], duration, duration * 3,
                         "The deadline is at most seven days after the as-of date.", pin=index < 2)
    spec["pinDeadline"] = index < 2
    return spec


def f07(index, draw, stream):
    counts = [2, 3, 2, 4]
    horizons = [10, 12, 14, 11]
    durations = [20, 30, 25, 35]
    duration = _duration(durations[index], draw)
    blocked = [add(ASOF, 2)]
    return _daily_bundle(
        "F07", index, draw, stream, [counts[index]], horizons[index], duration, duration * 3,
        "Sunday and one explicit civil date are blocked. The remaining open dates still hold the required misses.",
        weekdays=(0,), blocked=blocked,
    )


def f08(index, draw, stream):
    counts = [2, 3, 2, 4]
    horizons = [8, 10, 12, 9]
    durations = [20, 25, 30, 35]
    duration = _duration(durations[index], draw)
    occupancy = add(ASOF, 1)
    occupancy_minutes = duration
    limit = duration + max(1, duration // 2)
    extra = [_step("s-load", 1, "Keep an existing appointment", None, occupancy_minutes, due=occupancy, created=ASOF)]
    return _daily_bundle(
        "F08", index, draw, stream, [counts[index]], horizons[index], duration, limit,
        "A future appointment leaves too little room on its own date. Recovery is placed on a different date.",
        extras=extra, base_load={iso(occupancy): occupancy_minutes},
    )


def f09(index, draw, stream):
    daily_counts = [2, 3, 4, 2, 3, 4]
    weekly_counts = [1, 1, 2, 2, 1, 2]
    horizons = [16, 18, 20, 22, 24, 26]
    durations = [20, 25, 30, 35, 40, 15]
    return _mixed("F09", index, draw, stream, daily_counts[index], weekly_counts[index], horizons[index], _duration(durations[index], draw),
                  "The scenario contains a daily step and a weekly step. Both required sets fit on distinct dates under a loose limit.")


def _mixed(stratum, index, draw, stream, daily_count, weekly_count, horizon, duration, argument, intention="feasible-full", weekly_days=(4,), limit=None, pin=False, build_assignment=True):
    _title, texts = _domain(index, stream)
    limit = duration * 4 if limit is None else limit
    d_miss, d_done = _split(PAST, daily_count)
    w_past = _weekly_past(weekly_days)
    w_miss, w_done = _split(w_past, weekly_count)
    steps = [
        _step("s-daily", 0, texts[0], "daily", duration),
        _step("s-weekly", 1, texts[1], "weekly", duration, days=weekly_days),
    ]
    completions = [{"stepId": "s-daily", "date": iso(day)} for day in d_done]
    completions += [{"stepId": "s-weekly", "date": iso(day)} for day in w_done]
    items = _items("s-daily", d_miss, duration) + _items("s-weekly", w_miss, duration)
    certificate = _pack(items, _open(horizon), limit, {}, deadline_for(horizon) if pin else None) if build_assignment else None
    non_thursday = [day for day in _open(horizon) if sun0(day) not in set(weekly_days)]
    witness = []
    if build_assignment:
        for item, day in zip(_items("s-weekly", w_miss, duration), non_thursday):
            witness.append({"stepId": item["stepId"], "missedDate": item["missedDate"], "recoveryDate": iso(day)})
    availability = _availability(limit)
    required = [{"stepId": item["stepId"], "missedDate": item["missedDate"]} for item in items]
    return _base(stratum, index, draw, stream, horizon, steps, completions, required, limit, availability, "value", certificate, argument, intention, witness=witness if build_assignment else None)


def i01(index, draw, stream):
    daily_counts = [5, 6, 8, 9, 10, 12]
    horizons = [3, 4, 4, 5, 6, 7]
    weekly_counts = [1, 1, 1, 2, 1, 2]
    durations = [20, 25, 30, 20, 25, 30]
    duration = _duration(durations[index], draw)
    return _mixed("I01", index, draw, stream, daily_counts[index], weekly_counts[index], horizons[index], duration,
                  f"The daily step has {daily_counts[index]} required misses and only {horizons[index]} open dates.",
                  intention="infeasible-dates", limit=100, build_assignment=False)


def i02(index, draw, stream):
    duration = _duration([90, 45, 40, 50][index], draw)
    if index < 2:
        limit = [40, 30][index]
        horizon = 7
        misses, done = _split(PAST, 1)
        _title, texts = _domain(index, stream)
        steps = [_step("s-custom", 0, texts[0], "custom", duration, custom=misses)]
        spec = _base("I02", index, draw, stream, horizon, steps, [], [{"stepId": "s-custom", "missedDate": iso(misses[0])}],
                     limit, _availability(limit), "value", None,
                     f"The required duration {duration} exceeds the daily limit {limit}.", "infeasible-workload")
        return spec
    count = 4 if index == 2 else 5
    horizon = 3 if index == 2 else 4
    limit = 60 if index == 2 else 70
    _title, texts = _domain(index, stream)
    steps, required = [], []
    for offset in range(count):
        missed = PAST[offset]
        steps.append(_step(f"s-custom-{offset + 1}", offset, texts[offset % len(texts)], "custom", duration, custom=[missed]))
        required.append({"stepId": f"s-custom-{offset + 1}", "missedDate": iso(missed)})
    return _base("I02", index, draw, stream, horizon, steps, [], required, limit, _availability(limit), "value", None,
                 f"{count} recoveries cannot share a day under the limit, and only {horizon} dates are open.", "infeasible-workload")


def i03(index, draw, stream):
    counts = [28, 32, 40, 48]
    horizons = [8, 9, 10, 8]
    durations = [15, 20, 15, 20]
    count = counts[index]
    duration = _duration(durations[index], draw)
    groups, remaining = [], count
    while remaining:
        take = 14 if remaining >= 14 else remaining
        groups.append(take)
        remaining -= take
    _title, texts = _domain(index, stream)
    steps, required = [], []
    for offset, misses_n in enumerate(groups):
        misses, done = _split(PAST, misses_n)
        step_id = f"s-daily-{offset + 1}"
        steps.append(_step(step_id, offset, texts[offset % len(texts)], "daily", duration))
        required.extend({"stepId": step_id, "missedDate": iso(day)} for day in misses)
    return _base("I03", index, draw, stream, horizons[index], steps, [], required, 200, _availability(200), "value", None,
                 f"One daily step has 14 required misses and the horizon has only {horizons[index]} dates. The instance has {count} required misses, inside the 28 to 48 search-stress band.",
                 "infeasible-search-stress")


def p01(index, draw, stream):
    weekly_counts = [1, 2, 1, 2, 2, 1]
    horizons = [10, 12, 14, 16, 18, 20]
    durations = [20, 25, 30, 35, 40, 45]
    duration = _duration(durations[index], draw)
    spec = _mixed("P01", index, draw, stream, 2, weekly_counts[index], horizons[index], duration,
                  "Under the product occupancy rule the daily step has no free date. The weekly misses fit on other weekdays, so a nonempty proper subset is recoverable and the full eligible set is not.",
                  intention="partial-opportunity", limit=duration * 6)
    return spec


def p02(index, draw, stream):
    step_count = 8 if index == 0 else 9
    duration = _duration(20 if index == 0 else 25, draw)
    horizon = 21 if index == 0 else 28
    _title, texts = _domain(index, stream)
    steps, items = [], []
    for offset in range(step_count):
        step_id = f"s-daily-{offset + 1}"
        steps.append(_step(step_id, offset, texts[offset % len(texts)], "daily", duration))
        items.extend(_items(step_id, PAST, duration))
    limit = step_count * duration
    dates = _open(horizon)[:14]
    certificate = []
    for offset in range(step_count):
        step_items = [item for item in items if item["stepId"] == f"s-daily-{offset + 1}"]
        for item, day in zip(step_items, dates):
            certificate.append({"stepId": item["stepId"], "missedDate": item["missedDate"], "recoveryDate": iso(day)})
    required = [{"stepId": item["stepId"], "missedDate": item["missedDate"]} for item in items]
    return _base("P02", index, draw, stream, horizon, steps, [], required, limit, _availability(limit), "value", certificate,
                 f"{step_count} daily steps leave {14 * step_count} product-eligible misses, above the product maximum of 100. Track F still has one date per miss.",
                 "product-scope-rejected", witness=None)


def _unknown_case(stratum, index, draw, stream, horizon, limit, mode, availability, omit_limit, duration, intention, argument, unscheduled=False):
    _title, texts = _domain(index, stream)
    misses, done = _split(PAST, 1 if index % 2 == 0 else 2)
    steps = [_step("s-daily", 0, texts[0], "daily", duration)]
    completions = [{"stepId": "s-daily", "date": iso(day)} for day in done]
    if unscheduled:
        steps.append(_step("s-open", 1, texts[1], None, 30, created=ASOF))
    required = [{"stepId": "s-daily", "missedDate": iso(day)} for day in misses]
    certificate = None
    if stratum == "U05":
        opened = _open(horizon)
        certificate = [{"stepId": "s-daily", "missedDate": iso(day), "recoveryDate": iso(opened[pos])} for pos, day in enumerate(misses)]
    return _base(stratum, index, draw, stream, horizon, steps, completions, required, limit, availability, mode, certificate, argument, intention, witness=None, omit_limit=omit_limit)


def u01(index, draw, stream):
    limits = [60, 90, 45, 120]
    return _unknown_case("U01", index, draw, stream, 7 + index, limits[index], "value", _availability(limits[index]), False, None,
                         "missing-duration", "A numeric daily limit is present and the required step has no duration. The one-minute lower bound does not exceed the limit.")


def u02(index, draw, stream):
    return _unknown_case("U02", index, draw, stream, 7 + 2 * index, None, "value", _availability(None, workload="UNSPECIFIED"), True, 30,
                         "missing-limit", "The numeric daily limit is omitted and workload status is UNSPECIFIED, which is not unrestricted.")


def u03(index, draw, stream):
    return _unknown_case("U03", index, draw, stream, 6 + 2 * index, 60, "null", None, False, 30,
                         "null-availability", "Availability is explicitly null, so eligible dates are not known.")


def u04(index, draw, stream):
    return _unknown_case("U04", index, draw, stream, 7 + 2 * index, 60, "value", _availability(60), False, 30,
                         "ambiguous-schedule", "One step has no definite schedule, so the schedule check cannot be completed.", unscheduled=True)


def u05(index, draw, stream):
    return _unknown_case("U05", index, draw, stream, 8 + 2 * index, None, "value", _availability(None, workload="UNRESTRICTED"), True, None,
                         "unrestricted-workload", "Workload is explicitly unrestricted, so a missing duration does not block assignment.")


def e01(index, draw, stream):
    horizons = [7, 14, 21, 28]
    durations = [20, 30, 25, 40]
    duration = _duration(durations[index], draw)
    _title, texts = _domain(index, stream)
    steps = [_step("s-daily", 0, texts[0], "daily", duration)]
    completions = [{"stepId": "s-daily", "date": iso(day)} for day in PAST]
    return _base("E01", index, draw, stream, horizons[index], steps, completions, [], 80, _availability(80), "value", [],
                 "Every past occurrence is already completed, so the Track F required set is empty.", "empty-required", witness=[])


def x01(index, draw, stream):
    durations = [20, 30, 40, 25]
    duration = _duration(durations[index], draw)
    spec = _weekly_shape("X01", index, draw, stream, 2, 2, duration, duration * 4, (1, 4))
    spec["countingArgument"] = "Two misses of one step and exactly two open dates. The limit would allow both on one day, so same-step uniqueness is the constraint that forces distinct dates."
    spec["intention"] = "uniqueness-binding"
    return spec


def x02(index, draw, stream):
    horizons = [30, 45, 60]
    durations = [30, 40, 20]
    duration = _duration(durations[index], draw)
    _title, texts = _domain(index, stream)
    missed = parse("2026-11-20")
    steps = [_step("s-monthly", 0, texts[0], "monthly", duration, month_day=20)]
    opened = _open(horizons[index])
    certificate = [{"stepId": "s-monthly", "missedDate": iso(missed), "recoveryDate": iso(opened[0])}]
    return _base("X02", index, draw, stream, horizons[index], steps, [], [{"stepId": "s-monthly", "missedDate": iso(missed)}],
                 120, _availability(120), "value", certificate,
                 "The step repeats on day 20 of the month. The November occurrence is the required miss.", "monthly", witness=certificate)


def x03(index, draw, stream):
    horizons = [8, 12, 16]
    counts = [2, 3, 4]
    durations = [20, 30, 25]
    duration = _duration(durations[index], draw)
    _title, texts = _domain(index, stream)
    past_days = PAST[: counts[index]]
    future_days = [add(ASOF, 1), add(ASOF, 2)]
    steps = [_step("s-custom", 0, texts[0], "custom", duration, custom=[*past_days, *future_days])]
    opened = [day for day in _open(horizons[index]) if day not in set(future_days)]
    items = _items("s-custom", past_days, duration)
    certificate = _pack(items, opened, duration * 3, {iso(day): duration for day in future_days})
    return _base("X03", index, draw, stream, horizons[index], steps, [], 
                 [{"stepId": "s-custom", "missedDate": iso(day)} for day in past_days],
                 duration * 3, _availability(duration * 3), "value", certificate,
                 "The step occurs only on an explicit custom-date list. Recovery uses dates outside that list.",
                 "custom", witness=certificate)


BUILDERS = {
    "F01": f01, "F02": f02, "F03": f03, "F04": f04, "F05": f05, "F06": f06, "F07": f07, "F08": f08, "F09": f09,
    "I01": i01, "I02": i02, "I03": i03, "P01": p01, "P02": p02,
    "U01": u01, "U02": u02, "U03": u03, "U04": u04, "U05": u05,
    "E01": e01, "X01": x01, "X02": x02, "X03": x03,
}


def assign_ids(cells: list[dict]) -> list[dict]:
    ordered = sorted(cells, key=lambda cell: (cell["stratumId"], cell["stratumIndex"]))
    if len(ordered) != 100:
        raise RuntimeError(f"expected 100 cells, found {len(ordered)}")
    for number, cell in enumerate(ordered, start=1):
        scenario_id = f"P3G-{number:03d}"
        cell["scenarioId"] = scenario_id
        cell["goal"]["id"] = scenario_id
    return ordered
