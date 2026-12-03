"""Foundations for Task 41.3C.

This module loads frozen planner inputs, keeps reference records behind a
separate call, and records the frozen skip rules. It does not call a model,
does not invoke the Rule Planner, and does not score the holdout.
"""

from __future__ import annotations

import json
from pathlib import Path

FORBIDDEN_PLANNER_KEYS = {
    "stratumId",
    "stratumIndex",
    "intention",
    "certificate",
    "countingArgument",
    "pattern",
    "structural",
    "expected",
    "trackPWitness",
    "seed",
    "draw",
    "justification",
    "optimalCoverage",
}

TRIALS = (1, 2, 3, 4, 5)
FAILURE_STATUSES = (
    "PROVIDER_ERROR",
    "TIMEOUT",
    "PARSE_FAILURE",
    "SCHEMA_FAILURE",
    "NOT_RUN",
    "SKIPPED",
)


def load_planner(path: Path) -> dict:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    leaked = sorted(_keys(payload) & FORBIDDEN_PLANNER_KEYS)
    if leaked:
        raise ValueError(f"Planner input contains reference fields: {leaked}")
    return payload


def load_reference(path: Path) -> dict:
    """Load a hidden reference. Call this only after the candidate exists."""
    return json.loads(Path(path).read_text(encoding="utf-8"))


def trial_identifier(scenario_id: str, trial: int) -> str:
    if trial not in TRIALS:
        raise ValueError(f"Trial {trial} is outside 1..5.")
    return f"{scenario_id}/trial-{trial}"


def direct_llm_skipped(rule_status: str, required_count: int, rule_verified: bool) -> tuple[bool, str | None]:
    """Return whether Direct LLM B is skipped, and the reason when it is.

    `INFEASIBLE` skips B. A verified empty plan skips B.
    `SEARCH_FAILED` and `INSUFFICIENT_INFORMATION` do not skip B.
    """
    if rule_status == "INFEASIBLE":
        return True, "rule_infeasible"
    if required_count == 0 and rule_verified:
        return True, "verified_empty_plan"
    return False, None


def consolidation_skipped(
    rule_status: str,
    required_count: int,
    rule_verified: bool,
    rule_has_assignment: bool,
    llm_fresh_infeasibility: bool,
    llm_has_assignment: bool,
) -> tuple[bool, str | None]:
    skipped, reason = direct_llm_skipped(rule_status, required_count, rule_verified)
    if skipped:
        return True, reason
    if llm_fresh_infeasibility:
        return True, "llm_precheck_infeasible"
    if required_count == 0 and rule_verified:
        return True, "verified_empty_original"
    if not rule_has_assignment and not llm_has_assignment:
        return True, "no_assignment_list"
    return False, None


def smoke_development_planners(planner_dir: Path) -> dict:
    loaded = []
    for number in range(1, 13):
        scenario_id = f"DEV-{number:02d}"
        payload = load_planner(planner_dir / f"{scenario_id}.json")
        loaded.append(scenario_id)
        if payload.get("scenarioId") != scenario_id:
            raise ValueError(f"{scenario_id} planner identity does not match its file.")
    examples = {
        "search_failed_calls_b": direct_llm_skipped("SEARCH_FAILED", 2, False),
        "insufficient_information_calls_b": direct_llm_skipped("INSUFFICIENT_INFORMATION", 2, False),
        "infeasible_skips_b": direct_llm_skipped("INFEASIBLE", 2, False),
        "empty_verified_skips_b": direct_llm_skipped("PASS", 0, True),
    }
    if examples["search_failed_calls_b"][0] or examples["insufficient_information_calls_b"][0]:
        raise RuntimeError("A non-proof rule outcome skipped Direct LLM B.")
    if not examples["infeasible_skips_b"][0] or not examples["empty_verified_skips_b"][0]:
        raise RuntimeError("A required skip rule did not fire.")
    return {"developmentPlanners": len(loaded), "skipExamples": examples}


def _keys(value) -> set[str]:
    found: set[str] = set()
    if isinstance(value, dict):
        found.update(value)
        for item in value.values():
            found.update(_keys(item))
    elif isinstance(value, list):
        for item in value:
            found.update(_keys(item))
    return found
