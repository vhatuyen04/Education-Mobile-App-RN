"""Dates, seeded draws, and pattern keys for the Phase 3G generator.

The holdout seed for draw 0 is SHA-256 of
`phase3g-v1|{stratumId}|{index}|20261203`.
Draw k > 0 uses the same text plus `|draw|{k}`.
That is the predetermined sequence for the protocol's next seed draw.
No other random source is used.
"""

from __future__ import annotations

import hashlib
import json
from datetime import date, timedelta

ASOF = date(2026, 12, 3)
CREATED = date(2026, 11, 19)
PAST_START = CREATED
PAST_END = ASOF - timedelta(days=1)

DOMAINS = [
    ("University study", ["Read the lecture notes", "Solve the problem set", "Review the seminar text", "Summarise the reading"]),
    ("Language learning", ["Practise vocabulary", "Complete a listening drill", "Write a short paragraph", "Review the dialogue"]),
    ("Technical skills", ["Work through a coding exercise", "Read the reference chapter", "Reproduce a worked example", "Review the exercise"]),
    ("Reading", ["Read the assigned chapter", "Write a reading note", "Review the previous chapter", "Record a quotation"]),
    ("Fitness", ["Complete a training session", "Do a mobility routine", "Record the session", "Review the training note"]),
    ("Professional development", ["Prepare the work notes", "Review the project brief", "Update the task list", "Read the briefing note"]),
    ("Personal administration", ["Process the paperwork", "Review the household list", "File the documents", "Check the form"]),
]


def iso(value: date) -> str:
    return value.isoformat()


def parse(value: str) -> date:
    return date.fromisoformat(value)


def add(value: date, days: int) -> date:
    return value + timedelta(days=days)


def sun0(value: date) -> int:
    """Sunday is 0, matching the frozen verifier."""
    return (value.weekday() + 1) % 7


def span(start: date, end: date) -> list[date]:
    out = []
    cursor = start
    while cursor <= end:
        out.append(cursor)
        cursor += timedelta(days=1)
    return out


PAST = span(PAST_START, PAST_END)
assert len(PAST) == 14
assert sun0(ASOF) == 4


def deadline_for(horizon_days: int) -> date:
    return add(ASOF, horizon_days - 1)


def horizon_days(deadline: date) -> int:
    return (deadline - ASOF).days + 1


class Stream:
    def __init__(self, seed: bytes):
        self.seed = seed
        self.counter = 0

    def integer(self, low: int, high: int) -> int:
        if high < low:
            raise ValueError("empty range")
        digest = hashlib.sha256(self.seed + self.counter.to_bytes(4, "big")).digest()
        self.counter += 1
        return low + int.from_bytes(digest[:4], "big") % (high - low + 1)


def scenario_seed(stratum_id: str, index: int, draw: int) -> bytes:
    text = f"phase3g-v1|{stratum_id}|{index}|20261203"
    if draw:
        text += f"|draw|{draw}"
    return hashlib.sha256(text.encode("utf-8")).digest()


def canonical(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def family_of_spec(step: dict) -> str:
    repeat = step.get("repeat")
    if repeat in {"daily", "weekly", "monthly", "custom"}:
        return repeat
    if step.get("dueAt"):
        return "once"
    return "none"


def pattern_parts(steps: list[dict], required_count: int, horizon: int | None, daily_limit, availability_kind: str) -> dict:
    ordered = sorted(steps, key=lambda step: step["id"])
    durations = [step.get("durationMinutes") for step in ordered]
    durations.sort(key=lambda value: (value is None, -1 if value is None else value))
    return {
        "availabilityKind": availability_kind,
        "dailyLimit": daily_limit,
        "durationMultiset": durations,
        "horizonDays": horizon,
        "recurrenceFamilies": [family_of_spec(step) for step in ordered],
        "requiredCount": required_count,
    }


def availability_kind(mode: str, availability: dict | None) -> str:
    if mode == "omit":
        return "omitted"
    if mode == "null":
        return "null"
    blocked = availability["unavailableWeekdays"] or availability["unavailableDates"]
    return "restricted" if blocked else "unrestricted-days"


def dump(path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
