"""Generate the holdout, validate the reference solver, and freeze the inputs.

The protocol freeze file must already exist. This script refuses to continue
when that file does not match the Task 41.3A documents.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from collections import Counter
from pathlib import Path

from .common import canonical, dump, parse
from .construct import QUOTAS, assign_ids, build_cell
from .cpsat_reference import solve_track
from .eligibility import constraint_view, open_dates
from .enumerate_oracle import enumerate_instance
from .fixtures import build_fixtures

TASK = Path(__file__).resolve().parents[2]
REPO = TASK.parents[2]
BACKEND = REPO / "backend"
DATA = TASK / "data"
FORBIDDEN = {
    "stratumId", "stratumIndex", "intention", "certificate", "countingArgument", "pattern",
    "structural", "expected", "trackPWitness", "seed", "draw", "justification", "optimalCoverage",
}


def main() -> None:
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    freeze = json.loads((TASK / "protocol-freeze.json").read_text(encoding="utf-8"))
    _check_freeze(freeze)
    if (DATA / "holdout" / "planner").exists():
        raise SystemExit("Holdout planner files already exist. Refusing to overwrite them.")
    historical = _historical_keys()
    rejections = []
    reserved = set()
    fixtures = build_fixtures()
    for fixture in fixtures:
        reserved.add(canonical(fixture["structural"]))
    cells = []
    for stratum, quota in sorted(QUOTAS.items()):
        for index in range(quota):
            chosen = None
            for draw in range(50):
                spec = build_cell(stratum, index, draw)
                structural = canonical(spec["structural"])
                pattern = canonical(spec["pattern"])
                reason = None
                if structural in reserved or structural in historical:
                    reason = "structural-collision"
                elif any(canonical(cell["pattern"]) == pattern for cell in cells):
                    reason = "pattern-collision"
                if reason:
                    rejections.append({"stratumId": stratum, "index": index, "draw": draw, "reason": reason})
                    continue
                reserved.add(structural)
                chosen = spec
                break
            if chosen is None:
                raise SystemExit(f"Generation blocked for {stratum} index {index} after 50 draws.")
            cells.append(chosen)
    cells = assign_ids(cells)
    specs = fixtures + cells
    generation = DATA / "generation"
    dump(generation / "specs.json", specs)
    dump(generation / "rejections.json", rejections)
    materialised_path = generation / "materialised.json"
    _node("bridge/materialise.ts", [str(generation / "specs.json"), str(materialised_path)])
    materialised = json.loads(materialised_path.read_text(encoding="utf-8"))
    if len(materialised) != len(specs):
        raise SystemExit("Materialiser returned a different number of scenarios.")
    _post_check(specs, materialised)
    planner_dirs = {"development": DATA / "fixtures" / "planner", "holdout": DATA / "holdout" / "planner"}
    reference_dirs = {"development": DATA / "fixtures" / "reference", "holdout": DATA / "holdout" / "reference"}
    for spec, fact in zip(specs, materialised):
        kind = "development" if spec["scenarioId"].startswith("DEV-") else "holdout"
        dump(planner_dirs[kind] / f"{spec['scenarioId']}.json", _planner(spec, fact))
        dump(reference_dirs[kind] / f"{spec['scenarioId']}.json", _reference(spec, fact))
    _leakage_audit(planner_dirs["holdout"])
    _leakage_audit(planner_dirs["development"])
    results = _solve_all(specs)
    _verify_solver(results)
    enumeration = _enumerate(specs, results)
    _expect_development(specs, results, enumeration)
    _expect_holdout(specs, results)
    summary = _summary(specs, results, enumeration, rejections)
    dump(DATA / "validation" / "summary.json", summary)
    dump(DATA / "validation" / "enumeration.json", enumeration)
    manifest = _manifest(freeze, summary)
    dump(TASK / "dataset-manifest.json", manifest)
    reproduced = _reproduce_inputs(specs)
    manifest["inputReproduction"] = reproduced
    dump(TASK / "dataset-manifest.json", manifest)
    print(json.dumps({"scenarios": len(cells), "fixtures": len(fixtures), "rejections": len(rejections), "reproduction": reproduced}, indent=2))


def _check_freeze(freeze: dict) -> None:
    for relative, digest in {**freeze["protocolFiles"], **freeze["sourceFiles"]}.items():
        path = REPO / relative
        if _sha256(path) != digest:
            raise SystemExit(f"Protocol freeze does not match {relative}.")
    if (DATA / "holdout").exists():
        raise SystemExit("Holdout directory exists before generation.")


def _historical_keys() -> set[str]:
    keys = set()
    for relative in ("phase3e/phase3e-scenarios.tasks.json", "phase3f/phase3f-scenarios.tasks.json"):
        payload = json.loads((BACKEND / "research-output" / relative).read_text(encoding="utf-8"))
        for task in payload["tasks"]:
            keys.add(canonical(_historical_structural(task)))
    return keys


def _historical_structural(task: dict) -> dict:
    steps = []
    for step in task["snapshot"]["steps"]:
        schedule = step["schedule"]
        due = schedule.get("due") if schedule.get("type") == "once" else None
        repeat = schedule.get("repeat") if schedule.get("type") == "repeat" else ("custom" if schedule.get("type") == "custom" else None)
        steps.append({"id": step["id"], "repeat": repeat, "dueAt": due, "durationMinutes": step.get("taskDurationMinutes")})
    deadline = task["snapshot"]["goal"].get("deadline")
    as_of = parse(task["snapshot"]["asOf"])
    horizon = None if deadline is None else (parse(deadline) - as_of).days + 1
    constraints = task.get("constraints", {})
    if "availability" not in constraints:
        kind = "omitted"
    elif constraints["availability"] is None:
        kind = "null"
    else:
        availability = constraints["availability"]
        kind = "restricted" if availability.get("unavailableWeekdays") or availability.get("unavailableDates") else "unrestricted-days"
    limit = constraints["dailyWorkloadLimitMinutes"] if "dailyWorkloadLimitMinutes" in constraints else None
    from .common import pattern_parts
    return pattern_parts(steps, len(task.get("requiredRecovery", [])), horizon, limit, kind)


def _post_check(specs, materialised) -> None:
    deadlines = []
    for spec, fact in zip(specs, materialised):
        snapshot = fact["snapshot"]
        if snapshot["asOf"] != "2026-12-03":
            raise SystemExit(f"{spec['scenarioId']} has an unexpected as-of date.")
        occurrences = {(row["stepId"], row["date"]): row["status"] for row in snapshot["occurrences"]}
        for item in spec["required"]:
            if occurrences.get((item["stepId"], item["missedDate"])) != "MISSED":
                raise SystemExit(f"{spec['scenarioId']} required item is not a missed occurrence: {item}")
            if item["missedDate"] >= snapshot["asOf"]:
                raise SystemExit(f"{spec['scenarioId']} required date is not before as-of.")
        if spec.get("certificate") is not None and fact["certificate"]["dateVerdict"] != "PASS":
            raise SystemExit(f"{spec['scenarioId']} certificate failed: {fact['certificate']}")
        if spec.get("trackPWitness") is not None and fact["witness"]["dateVerdict"] != "PASS":
            raise SystemExit(f"{spec['scenarioId']} partial witness failed: {fact['witness']}")
        _dates_agree(spec, fact)
        if spec["scenarioId"].startswith("P3G-") and spec.get("pinDeadline") and spec.get("certificate"):
            if any(item["recoveryDate"] == spec["goal"]["deadline"] for item in spec["certificate"]):
                deadlines.append(spec["scenarioId"])
    pinned = [spec for spec in specs if spec.get("pinDeadline")]
    if len(deadlines) < 2:
        raise SystemExit("Fewer than two deadline-pinned scenarios place a recovery on the deadline.")
    if len(pinned) < 2:
        raise SystemExit("The deadline-boundary stratum did not pin two scenarios.")


def _dates_agree(spec, fact) -> None:
    constraints = _constraints(spec, "all_dates", spec["required"])
    view = constraint_view(constraints)
    if fact["candidateDates"] is None:
        if view["mode"] != "null" and fact["scheduleKnown"]:
            raise SystemExit(f"{spec['scenarioId']} lost its candidate dates.")
        return
    opened = open_dates(spec["asOf"], spec["goal"]["deadline"], view)
    if opened != fact["candidateDates"]:
        raise SystemExit(f"{spec['scenarioId']} candidate dates differ from the frozen context builder.")


def _planner(spec, fact) -> dict:
    rejected = fact["scopeRejected"]
    track_p = {
        "scopeRejected": rejected,
        "eligibleCount": fact["eligibleCount"],
        "constraints": _constraints(spec, "recovery_dates", [] if rejected else fact["eligible"]),
    }
    if not rejected:
        track_p["eligible"] = fact["eligible"]
    return {
        "scenarioId": spec["scenarioId"],
        "asOf": spec["asOf"],
        "snapshot": fact["snapshot"],
        "trackF": {"requiredRecovery": spec["required"], "constraints": _constraints(spec, "all_dates", spec["required"])},
        "trackP": track_p,
    }


def _reference(spec, fact) -> dict:
    return {
        "scenarioId": spec["scenarioId"],
        "stratumId": spec["stratumId"],
        "stratumIndex": spec["stratumIndex"],
        "draw": spec["draw"],
        "seed": spec["seed"],
        "domain": spec["domain"],
        "intention": spec["intention"],
        "countingArgument": spec["countingArgument"],
        "certificate": spec.get("certificate"),
        "trackPWitness": spec.get("trackPWitness"),
        "patternKey": spec["pattern"],
        "structuralKey": spec["structural"],
        "eligibleCount": fact["eligibleCount"],
        "scopeRejected": fact["scopeRejected"],
        "expected": spec.get("expected"),
    }


def _constraints(spec, scope, required) -> dict:
    constraints = {"workloadScope": scope, "requiredRecovery": required}
    if not spec["omitDailyLimit"]:
        constraints["dailyWorkloadLimitMinutes"] = spec["dailyWorkloadLimitMinutes"]
    if spec["availabilityMode"] == "null":
        constraints["availability"] = None
    elif spec["availabilityMode"] == "value":
        constraints["availability"] = spec["availability"]
    return constraints


def _solve_all(specs) -> list[dict]:
    solved = []
    for spec in specs:
        kind = "fixtures" if spec["scenarioId"].startswith("DEV-") else "holdout"
        planner = json.loads((DATA / kind / "planner" / f"{spec['scenarioId']}.json").read_text(encoding="utf-8"))
        track_f = solve_track(planner["snapshot"], planner["trackF"]["requiredRecovery"], planner["trackF"]["constraints"], "F", True)
        if planner["trackP"]["scopeRejected"]:
            track_p = {"track": "P", "status": "PRODUCT_SCOPE_REJECTED", "reason": "eligible_count_above_100", "assignments": None, "nativeStatus": None}
        else:
            track_p = solve_track(planner["snapshot"], planner["trackP"]["eligible"], planner["trackP"]["constraints"], "P", spec["scenarioId"].startswith("DEV-"))
        record = {"scenarioId": spec["scenarioId"], "trackF": _public(track_f), "trackP": _public(track_p)}
        dump(DATA / "solver" / f"{spec['scenarioId']}.json", record)
        solved.append(record)
        print(f"solved {spec['scenarioId']} F={track_f['status']} P={track_p['status']}", flush=True)
    return solved


def _public(result: dict) -> dict:
    hidden = {"assignments"}
    body = {key: value for key, value in result.items() if key not in hidden}
    body["assignmentCount"] = None if result.get("assignments") is None else len(result["assignments"])
    body["assignments"] = result.get("assignments")
    return body


def _verify_solver(results) -> None:
    requests = []
    for result in results:
        for track in ("trackF", "trackP"):
            body = result[track]
            if body.get("assignments") is None or body["status"] in {"UNKNOWN", "INFEASIBLE", "PRODUCT_SCOPE_REJECTED"}:
                continue
            requests.append({"scenarioId": result["scenarioId"], "track": "F" if track == "trackF" else "P", "assignments": body["assignments"]})
    request_path = DATA / "validation" / "verifier-requests.json"
    response_path = DATA / "validation" / "verifier.json"
    dump(request_path, requests)
    planner_root = DATA
    # The verifier reads files from one directory. Copy is unnecessary: call it twice.
    for folder in ("fixtures", "holdout"):
        subset = [item for item in requests if _folder_of(item["scenarioId"]) == folder]
        if not subset:
            continue
        subset_path = DATA / "validation" / f"verifier-requests-{folder}.json"
        out_path = DATA / "validation" / f"verifier-{folder}.json"
        dump(subset_path, subset)
        _node("bridge/verifyCandidates.ts", [str(DATA / folder / "planner"), str(subset_path), str(out_path)])
    verdicts = []
    for folder in ("fixtures", "holdout"):
        path = DATA / "validation" / f"verifier-{folder}.json"
        if path.exists():
            verdicts.extend(json.loads(path.read_text(encoding="utf-8")))
    dump(response_path, verdicts)
    by_key = {(item["scenarioId"], item["track"]): item for item in verdicts}
    for result in results:
        for track_name, track_code in (("trackF", "F"), ("trackP", "P")):
            body = result[track_name]
            if body.get("assignments") is None or body["status"] in {"UNKNOWN", "INFEASIBLE", "PRODUCT_SCOPE_REJECTED"}:
                continue
            verdict = by_key[(result["scenarioId"], track_code)]
            if verdict["dateVerdict"] != "PASS":
                body["status"] = "MODEL_INVALID"
                body["reason"] = "verifier_rejected_solver_candidate"
                body["verifier"] = verdict
                raise SystemExit(f"{result['scenarioId']} {track_code} candidate failed the verifier: {verdict}")
            body["verifier"] = {"dateVerdict": verdict["dateVerdict"], "verdict": verdict["verdict"]}


def _enumerate(specs, results) -> list[dict]:
    compared = []
    for spec, result in zip(specs, results):
        kind = "fixtures" if spec["scenarioId"].startswith("DEV-") else "holdout"
        planner = json.loads((DATA / kind / "planner" / f"{spec['scenarioId']}.json").read_text(encoding="utf-8"))
        for track, block in (("F", planner["trackF"]), ("P", planner["trackP"])):
            if track == "P" and block.get("scopeRejected"):
                continue
            required = block["requiredRecovery"] if track == "F" else block["eligible"]
            if not spec["scenarioId"].startswith("DEV-") and (len(required) > 3 or _too_wide(planner, required, block["constraints"], track)):
                continue
            oracle = enumerate_instance(planner["snapshot"], required, block["constraints"], track)
            solved = result["trackF" if track == "F" else "trackP"]
            compared.append({"scenarioId": spec["scenarioId"], "track": track, "oracle": oracle, "solverStatus": solved["status"], "solverCoverage": solved.get("assignmentCount")})
            if oracle["status"] == "NOT_ENUMERATED":
                continue
            if oracle["status"] != solved["status"]:
                raise SystemExit(f"Enumeration disagrees for {spec['scenarioId']} {track}: {oracle['status']} vs {solved['status']}")
            if oracle["status"] == "OPTIMAL" and oracle.get("maximumCoverage") != solved.get("assignmentCount"):
                raise SystemExit(f"Enumeration coverage disagrees for {spec['scenarioId']} {track}")
    return compared


def _too_wide(planner, required, constraints, track) -> bool:
    from .eligibility import information_decision, track_dates
    decision = information_decision(track, planner["snapshot"], required, constraints)
    if not decision.get("model"):
        return False
    widths = [len(track_dates(track, item, decision["openDates"], planner["snapshot"])) for item in required]
    return max(widths, default=0) > 5


def _expect_development(specs, results, enumeration) -> None:
    by_id = {item["scenarioId"]: item for item in results}
    for spec in specs:
        expected = spec.get("expected")
        if not expected:
            continue
        got = by_id[spec["scenarioId"]]
        for track, key in (("trackF", "trackF"), ("trackP", "trackP")):
            want = expected[key]
            body = got[track]
            if body["status"] != want["status"]:
                raise SystemExit(f"{spec['scenarioId']} {track} status {body['status']} != {want['status']}")
            if "coverage" in want and want["coverage"] is not None and body.get("assignmentCount") != want["coverage"]:
                raise SystemExit(f"{spec['scenarioId']} {track} coverage {body.get('assignmentCount')} != {want['coverage']}")
            if want.get("reason") and body.get("reason") != want["reason"] and body.get("domainReason") != want["reason"]:
                raise SystemExit(f"{spec['scenarioId']} {track} reason {body.get('reason')} / {body.get('domainReason')}")


def _expect_holdout(specs, results) -> None:
    by_id = {item["scenarioId"]: item for item in results}
    for spec in specs:
        if not spec["scenarioId"].startswith("P3G-"):
            continue
        body = by_id[spec["scenarioId"]]
        intention = spec["intention"]
        track_f = body["trackF"]
        if spec.get("certificate") is not None and track_f["status"] != "OPTIMAL":
            raise SystemExit(f"{spec['scenarioId']} has a verified certificate but solver status {track_f['status']}")
        if intention.startswith("infeasible") and track_f["status"] != "INFEASIBLE":
            raise SystemExit(f"{spec['scenarioId']} intended infeasible but solver status {track_f['status']}")
        if intention.startswith("missing") or intention in {"null-availability", "ambiguous-schedule"}:
            if track_f["status"] != "UNKNOWN" or track_f.get("reason") != "insufficient_information":
                raise SystemExit(f"{spec['scenarioId']} was not recorded as insufficient information.")
        if intention == "product-scope-rejected" and body["trackP"]["status"] != "PRODUCT_SCOPE_REJECTED":
            raise SystemExit(f"{spec['scenarioId']} was not scope-rejected.")
        if intention == "partial-opportunity":
            coverage = body["trackP"].get("assignmentCount")
            witness = len(spec.get("trackPWitness") or [])
            eligible = json.loads((DATA / "holdout" / "reference" / f"{spec['scenarioId']}.json").read_text(encoding="utf-8"))["eligibleCount"]
            if body["trackP"]["status"] != "OPTIMAL" or coverage is None or coverage < witness or coverage >= eligible:
                raise SystemExit(f"{spec['scenarioId']} partial reference {body['trackP']['status']} coverage {coverage} witness {witness} eligible {eligible}")


def _summary(specs, results, enumeration, rejections) -> dict:
    holdout = [spec for spec in specs if spec["scenarioId"].startswith("P3G-")]
    counts = Counter(spec["stratumId"] for spec in holdout)
    by_id = {item["scenarioId"]: item for item in results}
    distribution = {"trackF": Counter(), "trackP": Counter()}
    for spec in specs:
        result = by_id[spec["scenarioId"]]
        distribution["trackF"][result["trackF"]["status"]] += 1
        distribution["trackP"][result["trackP"]["status"]] += 1
    return {
        "holdout": len(holdout),
        "fixtures": 12,
        "quotas": dict(counts),
        "rejections": len(rejections),
        "statusCounts": {track: dict(counter) for track, counter in distribution.items()},
        "enumerationComparisons": len(enumeration),
        "information": Counter(spec["intention"] for spec in holdout),
    }


def _manifest(freeze, summary) -> dict:
    files = {}
    for path in sorted(DATA.rglob("*.json")):
        if "verifier-requests" in path.name:
            continue
        files[str(path.relative_to(TASK)).replace("\\", "/")] = _sha256(path)
    code = {}
    for path in sorted((TASK / "py").rglob("*.py")):
        code[str(path.relative_to(TASK)).replace("\\", "/")] = _sha256(path)
    for path in sorted((TASK / "bridge").glob("*.ts")):
        code[str(path.relative_to(TASK)).replace("\\", "/")] = _sha256(path)
    import ortools
    return {
        "protocolVersion": "41.3A-v1",
        "protocolFreeze": freeze,
        "solver": {"package": "ortools", "version": ortools.__version__, "python": sys.version.split()[0], "workers": 1, "seed": 1},
        "summary": summary,
        "files": files,
        "code": code,
    }


def _reproduce_inputs(specs) -> dict:
    second = DATA / "reproduction"
    if second.exists():
        raise SystemExit("Reproduction directory already exists.")
    dump(second / "specs.json", specs)
    _node("bridge/materialise.ts", [str(second / "specs.json"), str(second / "materialised.json")])
    original = json.loads((DATA / "generation" / "materialised.json").read_text(encoding="utf-8"))
    repeat = json.loads((second / "materialised.json").read_text(encoding="utf-8"))
    same = canonical(original) == canonical(repeat)
    return {"materialisedByteComparison": "canonical-json-equal" if same else "different", "equal": same}


def _leakage_audit(directory: Path) -> None:
    for path in directory.glob("*.json"):
        payload = json.loads(path.read_text(encoding="utf-8"))
        found = sorted(_keys(payload) & FORBIDDEN)
        if found:
            raise SystemExit(f"Reference field leaked into {path.name}: {found}")


def _keys(value) -> set[str]:
    found = set()
    if isinstance(value, dict):
        found.update(value)
        for item in value.values():
            found.update(_keys(item))
    elif isinstance(value, list):
        for item in value:
            found.update(_keys(item))
    return found


def _folder_of(scenario_id: str) -> str:
    return "fixtures" if scenario_id.startswith("DEV-") else "holdout"


def _node(script: str, arguments: list[str]) -> None:
    command = ["npx.cmd" if os.name == "nt" else "npx", "tsx", str(TASK / script), *arguments]
    completed = subprocess.run(command, cwd=BACKEND, text=True, capture_output=True)
    if completed.returncode != 0:
        raise SystemExit(completed.stdout + "\n" + completed.stderr)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    return digest.hexdigest()


if __name__ == "__main__":
    main()
