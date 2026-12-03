"""Hand-built DEV-01 to DEV-12 fixtures.

These instances are not part of the holdout. Optima stated here are counting
arguments, checked later by exhaustive enumeration and by the verifier.
"""

from __future__ import annotations

from .common import ASOF, PAST, Stream, add, iso
from .construct import _availability, _base, _step

# Reuse the cell builder's shape, then overwrite the identity fields.


def _finish(spec, scenario_id, track_f, track_p, justification):
    spec["scenarioId"] = scenario_id
    spec["goal"]["id"] = scenario_id
    spec["kind"] = "development"
    spec["expected"] = {"trackF": track_f, "trackP": track_p, "justification": justification}
    return spec


def _one(scenario_id, horizon, steps, completions, required, limit, availability, mode, certificate, argument, intention, witness, track_f, track_p, justification, omit_limit=False):
    spec = _base("DEV", int(scenario_id[-2:]) - 1, 0, Stream(b"development-fixture"), horizon, steps, completions, required, limit, availability, mode, certificate, argument, intention, witness=witness, omit_limit=omit_limit)
    # _base consumes a stream for the domain. Development fixtures are hand named.
    spec["domain"] = "Development fixture"
    spec["goal"]["title"] = "Development fixture"
    spec["seed"] = "hand-built"
    return _finish(spec, scenario_id, track_f, track_p, justification)


def _custom(step_id, text, duration, dates):
    return _step(step_id, 0, text, "custom", duration, custom=dates)


def build_fixtures():
    d3, d4, d5, d6, d8 = (add(ASOF, n) for n in (0, 1, 2, 3, 5))
    nov20, nov21, nov22 = (add(ASOF, -13), add(ASOF, -12), add(ASOF, -11))
    fixtures = []

    fixtures.append(_one(
        "DEV-01", 4,
        [_step("s-weekly", 0, "Read the lecture notes", "weekly", 30, days=(4,))],
        [{"stepId": "s-weekly", "date": "2026-11-19"}],
        [{"stepId": "s-weekly", "missedDate": "2026-11-26"}],
        90, _availability(90), "value",
        [{"stepId": "s-weekly", "missedDate": "2026-11-26", "recoveryDate": iso(d4)}],
        "One 30-minute miss fits on any of the four open days under a 90-minute limit. Thursday 3 December is occupied for the product contract, so the witness uses 4 December.",
        "feasible-full",
        [{"stepId": "s-weekly", "missedDate": "2026-11-26", "recoveryDate": iso(d4)}],
        {"status": "OPTIMAL", "coverage": 1}, {"status": "OPTIMAL", "coverage": 1},
        "One required miss and four Track F dates. The assignment is feasible, so the full-recovery optimum is coverage 1.",
    ))

    fixtures.append(_one(
        "DEV-02", 2,
        [_step("s-daily", 0, "Solve the problem set", "daily", 20)],
        [{"stepId": "s-daily", "date": iso(day)} for day in PAST[:-3]],
        [{"stepId": "s-daily", "missedDate": iso(day)} for day in PAST[-3:]],
        100, _availability(100), "value", None,
        "Three misses of one daily step and only two open dates. Same-step uniqueness makes full recovery impossible.",
        "infeasible-dates", None,
        {"status": "INFEASIBLE", "coverage": None}, {"status": "OPTIMAL", "coverage": 0},
        "Track F needs three dates and has two. Track P has no free date because the daily step already occupies both open dates, so maximum coverage is 0.",
    ))

    fixtures.append(_one(
        "DEV-03", 4,
        [_custom("s-custom", "Read the reference chapter", 50, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        30, _availability(30), "value", None,
        "The required activity is 50 minutes and the daily limit is 30.",
        "infeasible-workload", None,
        {"status": "INFEASIBLE", "coverage": None}, {"status": "OPTIMAL", "coverage": 0},
        "No date can host 50 minutes under a 30-minute limit. Track P therefore has maximum coverage 0, which is feasible as the empty assignment.",
    ))

    fixtures.append(_one(
        "DEV-04", 2,
        [_custom("s-custom", "Write a reading note", 30, [nov20, nov21])],
        [], [
            {"stepId": "s-custom", "missedDate": iso(nov20)},
            {"stepId": "s-custom", "missedDate": iso(nov21)},
        ],
        40, _availability(40), "value",
        [
            {"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)},
            {"stepId": "s-custom", "missedDate": iso(nov21), "recoveryDate": iso(d4)},
        ],
        "Two 30-minute misses cannot share a day: uniqueness forbids it, and 60 exceeds the limit of 40. Two open dates are enough.",
        "feasible-interacting",
        [
            {"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)},
            {"stepId": "s-custom", "missedDate": iso(nov21), "recoveryDate": iso(d4)},
        ],
        {"status": "OPTIMAL", "coverage": 2}, {"status": "OPTIMAL", "coverage": 2},
        "The only full assignments are the two permutations of the two dates. Maximum partial coverage is also 2.",
    ))

    fixtures.append(_one(
        "DEV-05", 4,
        [
            _custom("s-custom", "Complete a training session", 30, [nov20]),
            _step("s-load", 1, "Keep an existing appointment", None, 40, due=d4, created=ASOF),
        ],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        60, _availability(60), "value",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        "4 December already holds 40 minutes. Adding 30 exceeds 60. 3 December is free.",
        "feasible-occupancy",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        {"status": "OPTIMAL", "coverage": 1}, {"status": "OPTIMAL", "coverage": 1},
        "Existing occupancy removes one date by capacity. Another open date remains, so both contracts can recover the single miss.",
    ))

    fixtures.append(_one(
        "DEV-06", 6,
        [_custom("s-custom", "Process the paperwork", 20, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        60, _availability(60, weekdays=(0,), dates=(d5,)), "value",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        "Sunday and 5 December are blocked. 3 December is open and has room.",
        "feasible-blocked",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        {"status": "OPTIMAL", "coverage": 1}, {"status": "OPTIMAL", "coverage": 1},
        "Blocked weekdays and one blocked civil date remove candidates. At least one eligible date remains.",
    ))

    fixtures.append(_one(
        "DEV-07", 1,
        [_custom("s-custom", "Review the project brief", 20, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        60, _availability(60), "value",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        "The deadline is the as-of date, so the only legal recovery date is the deadline itself.",
        "feasible-deadline",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        {"status": "OPTIMAL", "coverage": 1}, {"status": "OPTIMAL", "coverage": 1},
        "The horizon contains exactly one date, and that date is the deadline. Assigning the miss there is feasible.",
    ))

    fixtures.append(_one(
        "DEV-08", 4,
        [_custom("s-custom", "Read the assigned chapter", None, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        60, _availability(60), "value", None,
        "The duration is missing. A one-minute lower bound does not exceed the limit of 60, so the missing value is not a proof of overload.",
        "missing-duration", None,
        {"status": "UNKNOWN", "reason": "insufficient_information"},
        {"status": "UNKNOWN", "reason": "insufficient_information"},
        "The reference does not invent a duration. Both tracks stay domain-level insufficient information.",
    ))

    fixtures.append(_one(
        "DEV-09", 4,
        [_custom("s-custom", "Prepare the work notes", 30, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        None, _availability(None, workload="UNSPECIFIED"), "value", None,
        "No numeric daily limit is present, and workload status is not unrestricted.",
        "missing-limit", None,
        {"status": "UNKNOWN", "reason": "insufficient_information"},
        {"status": "UNKNOWN", "reason": "insufficient_information"},
        "A missing limit is not treated as unlimited. The model is not built.",
        omit_limit=True,
    ))

    fixtures.append(_one(
        "DEV-10", 3,
        [_custom("s-custom", "Practise vocabulary", None, [nov20])],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        None, _availability(None, workload="UNRESTRICTED"), "value",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        "Workload is explicitly unrestricted, so the missing duration does not prevent an assignment.",
        "unrestricted",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)}],
        {"status": "OPTIMAL", "coverage": 1}, {"status": "OPTIMAL", "coverage": 1},
        "Three open dates can each host the single miss. No workload inequality is posted.",
        omit_limit=True,
    ))

    fixtures.append(_one(
        "DEV-11", 2,
        [_custom("s-custom", "Do a mobility routine", 30, [nov20, nov21, nov22])],
        [], [
            {"stepId": "s-custom", "missedDate": iso(nov20)},
            {"stepId": "s-custom", "missedDate": iso(nov21)},
            {"stepId": "s-custom", "missedDate": iso(nov22)},
        ],
        30, _availability(30), "value", None,
        "Three misses, two dates, and a limit that allows only one recovery per date. Full assignment is impossible. Two is the maximum.",
        "partial-optimum",
        [
            {"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d3)},
            {"stepId": "s-custom", "missedDate": iso(nov21), "recoveryDate": iso(d4)},
        ],
        {"status": "INFEASIBLE", "coverage": None}, {"status": "OPTIMAL", "coverage": 2},
        "Each date can take one 30-minute recovery. Two dates give maximum coverage 2, which is short of the three required misses.",
    ))

    fixtures.append(_one(
        "DEV-12", 4,
        [
            _custom("s-custom", "File the documents", 20, [nov20]),
            _step("s-load", 1, "Keep an existing appointment", None, 80, due=d3, created=ASOF),
        ],
        [], [{"stepId": "s-custom", "missedDate": iso(nov20)}],
        50, _availability(50), "value", None,
        "3 December already requires 80 minutes. The historical all-dates contract rejects every plan. The recovery-dates contract still allows 4 December, which has no existing load.",
        "scope-difference",
        [{"stepId": "s-custom", "missedDate": iso(nov20), "recoveryDate": iso(d4)}],
        {"status": "INFEASIBLE", "coverage": None}, {"status": "OPTIMAL", "coverage": 1},
        "Track F checks the overloaded as-of date even when the recovery is placed elsewhere. Track P checks a date only when a recovery uses it.",
    ))
    if len(fixtures) != 12:
        raise RuntimeError("development fixture count")
    return fixtures
