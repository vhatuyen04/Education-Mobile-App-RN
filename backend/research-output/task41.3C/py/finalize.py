"""Descriptive preparation for Task 41.3D. No hypothesis test is computed."""

from __future__ import annotations

import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

from phase3g.eligibility import constraint_view, open_dates, track_dates

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
B = ROOT.parent / "task41.3B" / "data"
PLANNER = B / "holdout" / "planner"
SOLVER = B / "solver"
REFERENCE = B / "holdout" / "reference"


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def mean(values: list[float]) -> float | None:
    return None if not values else sum(values) / len(values)


def scenario_number(scenario_id: str) -> int:
    return int(scenario_id.split("-")[1])


def arm_row(candidate: dict) -> dict:
    required = candidate["verifiedCoverage"]["required"]
    verdict = candidate.get("verdict")
    verified = candidate["verifiedCoverage"]["covered"] if verdict == "PASS" else 0
    return {
        "status": candidate.get("status"),
        "reason": candidate.get("reason"),
        "verdict": verdict,
        "raw": candidate["rawCoverage"]["covered"],
        "verified": verified,
        "required": required,
        "violations": candidate.get("violationCodes") or [],
        "notEvaluated": candidate.get("notEvaluated") or [],
        "quality": candidate.get("quality"),
        "claim": candidate.get("feasibilityClaim"),
        "apiCalls": candidate.get("apiCalls") or 0,
        "inputTokens": candidate.get("inputTokens"),
        "outputTokens": candidate.get("outputTokens"),
        "latencyMs": candidate.get("latencyMs"),
    }


def fraction(verified: int, required: int) -> float | None:
    if required <= 0:
        return None
    return verified / required


def summarise_arm(name: str, by_scenario: dict[str, list[dict]], primary: list[str], feasible: list[str]) -> dict:
    def scenario_mean(ids: list[str], key: str) -> dict:
        fractions = []
        fulls = []
        pooled_v = 0
        pooled_n = 0
        for scenario_id in ids:
            rows = by_scenario[scenario_id]
            observed = [row for row in rows if row["status"] != "provider_error"]
            if not observed:
                continue
            required = observed[0]["required"]
            verified_mean = sum(row["verified"] for row in observed) / len(observed)
            full_mean = sum(1 for row in observed if row["verdict"] == "PASS" and row["verified"] == required) / len(observed)
            fractions.append(verified_mean / required)
            fulls.append(full_mean)
            pooled_v += verified_mean
            pooled_n += required
        return {
            "scenarios": len(fractions),
            "unweightedMeanFraction": mean(fractions),
            "unweightedFullRecovery": mean(fulls),
            "pooledVerified": pooled_v,
            "pooledRequired": pooled_n,
            "pooledFraction": None if not pooled_n else pooled_v / pooled_n,
        }

    rows = [row for rows in by_scenario.values() for row in rows]
    return {
        "arm": name,
        "trialRecords": len(rows),
        "status": dict(Counter(row["status"] for row in rows)),
        "reason": dict(Counter(row["reason"] for row in rows)),
        "dateVerdict": dict(Counter(row["verdict"] for row in rows)),
        "primaryF": scenario_mean(primary, "verified"),
        "solverFeasibleNonemptyF": scenario_mean(feasible, "verified"),
        "violations": dict(Counter(code for row in rows for code in row["violations"])),
        "providerErrors": sum(1 for row in rows if row["status"] == "provider_error"),
        "invalidResponses": sum(1 for row in rows if row["status"] == "invalid_response"),
    }


def main() -> None:
    rules = {path.stem: load(path) for path in (DATA / "rule").glob("P3G-*.json")}
    products = {path.stem: load(path) for path in (DATA / "trackp").glob("P3G-*.json")}
    solvers = {path.stem: load(path) for path in SOLVER.glob("P3G-*.json")}
    hidden = {path.stem: load(path) for path in REFERENCE.glob("P3G-*.json")}
    quality = {path.stem: load(path) for path in (DATA / "trackp-quality").glob("P3G-*.json")}
    trials_by: dict[str, list[dict]] = defaultdict(list)
    for path in sorted((DATA / "trials").glob("P3G-*/trial-*.json")):
        trials_by[path.parent.name].append(load(path))

    ids = sorted(rules, key=scenario_number)
    required = {}
    for scenario_id in ids:
        sample = trials_by[scenario_id][0]["candidates"]["A"]["verifiedCoverage"]["required"]
        required[scenario_id] = sample

    primary = [scenario_id for scenario_id in ids if required[scenario_id] > 0]
    empty = [scenario_id for scenario_id in ids if required[scenario_id] == 0]
    feasible = [
        scenario_id for scenario_id in primary
        if solvers[scenario_id]["trackF"]["status"] == "OPTIMAL"
    ]
    resolved = [
        scenario_id for scenario_id in ids
        if solvers[scenario_id]["trackF"]["status"] in {"OPTIMAL", "INFEASIBLE"}
    ]

    arms = {}
    derived_best = defaultdict(list)
    derived_hybrid = defaultdict(list)
    for scenario_id, trials in trials_by.items():
        for source in ("A", "B", "C"):
            arms.setdefault(source, defaultdict(list))
            for trial in trials:
                arms[source][scenario_id].append(arm_row(trial["candidates"][source]))
        for trial in trials:
            best_source = trial.get("bestVerifiedOriginal")
            hybrid_source = trial.get("selectedVerified")
            required_count = required[scenario_id]
            best_verified = 0 if not best_source else arm_row(trial["candidates"][best_source])["verified"]
            hybrid_verified = 0 if not hybrid_source else arm_row(trial["candidates"][hybrid_source])["verified"]
            derived_best[scenario_id].append({
                "verified": best_verified if (best_source and trial["candidates"][best_source]["verdict"] == "PASS") else 0,
                "required": required_count,
                "verdict": None if not best_source else trial["candidates"][best_source]["verdict"],
                "status": "derived",
                "reason": best_source,
                "violations": [],
            })
            derived_hybrid[scenario_id].append({
                "verified": hybrid_verified if (hybrid_source and trial["candidates"][hybrid_source]["verdict"] == "PASS") else 0,
                "required": required_count,
                "verdict": None if not hybrid_source else trial["candidates"][hybrid_source]["verdict"],
                "status": "derived",
                "reason": hybrid_source,
                "violations": [],
            })

    # Rule is a single observation. Replace the five copied A rows with that observation.
    rule_arm = defaultdict(list)
    for scenario_id, rule in rules.items():
        verification = rule.get("verification") or {}
        verdict = verification.get("dateVerdict")
        covered = (verification.get("verifiedCoverage") or {}).get("covered", 0)
        required_count = (verification.get("verifiedCoverage") or {}).get("required", required[scenario_id])
        rule_arm[scenario_id].append({
            "status": "candidate" if rule["outcome"] == "PLAN_GENERATED" else "no_candidate",
            "reason": rule["outcome"],
            "verdict": verdict,
            "raw": (verification.get("rawCoverage") or {}).get("covered", 0),
            "verified": covered if verdict == "PASS" else 0,
            "required": required_count,
            "violations": verification.get("violationCodes") or [],
            "notEvaluated": verification.get("notEvaluated") or [],
        })

    summaries = {
        "A": summarise_arm("A", rule_arm, primary, feasible),
        "B": summarise_arm("B", arms["B"], primary, feasible),
        "C": summarise_arm("C", arms["C"], primary, feasible),
        "bestVerifiedAB": summarise_arm("bestVerifiedAB", derived_best, primary, feasible),
        "finalHybrid": summarise_arm("finalHybrid", derived_hybrid, primary, feasible),
    }

    selection = Counter()
    best = Counter()
    outcome = Counter()
    rescue = 0
    b_strict = 0
    c_quality = 0
    c_rescue = 0
    claims = Counter()
    claim_agree = {"compared": 0, "agree": 0}
    latency = []
    for trials in trials_by.values():
        for trial in trials:
            selection[trial.get("selectedVerified")] += 1
            best[trial.get("bestVerifiedOriginal")] += 1
            outcome[trial.get("outcome")] += 1
            latency.append(trial.get("runtimeMs") or 0)
            if trial.get("selectionReason") == "consolidation_improved_quality":
                c_quality += 1
            if trial.get("selectionReason") == "consolidation_rescued_recovery":
                c_rescue += 1
            a = arm_row(trial["candidates"]["A"])
            b = arm_row(trial["candidates"]["B"])
            if a["verified"] == 0 and b["verified"] > 0 and b["verdict"] == "PASS":
                rescue += 1
            if (
                a["verdict"] == "PASS" and b["verdict"] == "PASS"
                and a["verified"] == b["verified"] == a["required"] > 0
                and a["quality"] and b["quality"]
                and a["quality"]["minRemainingMinutes"] is not None
                and b["quality"]["minRemainingMinutes"] is not None
            ):
                better = b["quality"]["minRemainingMinutes"] > a["quality"]["minRemainingMinutes"]
                equal_minutes = b["quality"]["minRemainingMinutes"] == a["quality"]["minRemainingMinutes"]
                better_buffer = (b["quality"]["deadlineBufferDays"] or -1) > (a["quality"]["deadlineBufferDays"] or -1)
                if better or (equal_minutes and better_buffer):
                    b_strict += 1
            reference = solvers[trial["scenarioId"]]["trackF"]["status"]
            claim = b.get("claim")
            if claim and reference in {"OPTIMAL", "INFEASIBLE"}:
                expected = "FEASIBLE" if reference == "OPTIMAL" else "INFEASIBLE"
                claim_agree["compared"] += 1
                claim_agree["agree"] += int(claim == expected)
            elif claim and reference == "UNKNOWN":
                claims["excluded_unresolved"] += 1
            claims[claim] += 1

    latency.sort()
    def percentile(rank: float) -> float:
        index = min(len(latency) - 1, max(0, round((len(latency) - 1) * rank)))
        return latency[index]

    product_rows = []
    gaps = []
    for scenario_id in ids:
        product = products[scenario_id]
        reference = solvers[scenario_id]["trackP"]
        row = {
            "scenarioId": scenario_id,
            "outcome": product["outcome"],
            "fullOutcome": product.get("fullOutcome"),
            "partialOutcome": product.get("partialOutcome"),
            "eligible": product["eligibleCount"],
            "selected": product["selectedCount"],
            "verified": product["verified"],
            "dateVerdict": product.get("dateVerdict"),
            "referenceStatus": reference.get("status"),
            "referenceCoverage": reference.get("assignmentCount"),
            "domainReason": reference.get("domainReason") or reference.get("reason"),
        }
        if reference.get("status") == "OPTIMAL" and reference.get("assignmentCount") is not None and 1 <= product["eligibleCount"] <= 100:
            row["gap"] = reference["assignmentCount"] - product["verified"]
            gaps.append(row["gap"])
        product_rows.append(row)

    quality_compare = []
    for scenario_id, row in quality.items():
        if row.get("qualityStatus") != "OPTIMAL":
            continue
        left = row.get("productQuality") or {}
        right = row.get("quality") or {}
        if left.get("minRemainingMinutes") is None or right.get("minRemainingMinutes") is None:
            continue
        quality_compare.append({
            "scenarioId": scenario_id,
            "minutesEqual": left.get("minRemainingMinutes") == right.get("minRemainingMinutes"),
            "bufferEqual": left.get("deadlineBufferDays") == right.get("deadlineBufferDays"),
        })

    attempts = []
    secret_hits = 0
    b_leak = 0
    forbidden_hits = 0
    for path in (DATA / "attempts").rglob("attempt-*.json"):
        record = load(path)
        attempts.append(record)
        blob = json.dumps(record.get("request") or {})
        if "sk-" in blob or "Bearer " in blob or "OPENAI_API_KEY" in blob:
            secret_hits += 1
        messages = (record.get("request") or {}).get("messages") or []
        user = " ".join(message.get("content", "") for message in messages if message.get("role") == "user")
        for token in ("stratumId", "countingArgument", "optimalCoverage", "trackPWitness", "certificate", "intention"):
            if token in user:
                forbidden_hits += 1
        if record.get("stage") == "B" and "originalPlans" in user:
            b_leak += 1

    ledger = load(DATA / "ledger.json")
    input_tokens = sum(record.get("inputTokens") or 0 for record in attempts)
    output_tokens = sum(record.get("outputTokens") or 0 for record in attempts)
    cached = sum(record.get("cachedInputTokens") or 0 for record in attempts)
    missing_usage = sum(1 for record in attempts if record.get("httpStatus") == 200 and record.get("usageMissing"))

    contracts = []
    for scenario_id in ids:
        planner = load(PLANNER / f"{scenario_id}.json")
        snapshot = planner["snapshot"]
        view = constraint_view(planner["trackF"]["constraints"])
        opened = open_dates(snapshot["asOf"], snapshot["goal"]["deadline"], view)
        f_items = planner["trackF"]["requiredRecovery"]
        p_items = planner["trackP"].get("eligible") or []
        f_dates = [len(track_dates("F", item, opened or [], snapshot)) for item in f_items] if opened is not None else []
        p_dates = [len(track_dates("P", item, opened or [], snapshot)) for item in p_items] if opened is not None else []
        f_key = {(item["stepId"], item["missedDate"]) for item in f_items}
        p_key = {(item["stepId"], item["missedDate"]) for item in p_items}
        solver_f = solvers[scenario_id]["trackF"]
        solver_p = solvers[scenario_id]["trackP"]
        contracts.append({
            "scenarioId": scenario_id,
            "trackFRequired": len(f_items),
            "trackPEligible": planner["trackP"].get("eligibleCount"),
            "requiredSetsEqual": f_key == p_key,
            "scopeRejected": bool(planner["trackP"].get("scopeRejected")),
            "openDateCount": None if opened is None else len(opened),
            "trackFDateCounts": f_dates,
            "trackPDateCounts": p_dates,
            "productDatesAllZero": bool(p_items) and all(count == 0 for count in p_dates),
            "trackFStatus": solver_f.get("status"),
            "trackFCoverage": solver_f.get("assignmentCount"),
            "trackFDomain": solver_f.get("reason") or solver_f.get("domainReason"),
            "trackPStatus": solver_p.get("status"),
            "trackPCoverage": solver_p.get("assignmentCount"),
            "trackPDomain": solver_p.get("reason") or solver_p.get("domainReason"),
            "intention": hidden[scenario_id].get("intention"),
        })

    classes = Counter()
    for row in contracts:
        if row["scopeRejected"]:
            classes["scope_rejected"] += 1
        elif row["trackFDomain"] == "insufficient_information" or row["trackPDomain"] == "insufficient_information":
            classes["insufficient_information"] += 1
        elif not row["requiredSetsEqual"]:
            classes["required_sets_differ"] += 1
        elif row["productDatesAllZero"] and row["trackFRequired"]:
            classes["product_occupancy_leaves_no_date"] += 1
        elif row["trackFCoverage"] == row["trackPCoverage"]:
            classes["same_proved_coverage"] += 1
        else:
            classes["product_optimum_below_track_f"] += 1

    analysis = DATA / "analysis-ready"
    analysis.mkdir(exist_ok=True)
    with (analysis / "scenarios.jsonl").open("w", encoding="utf-8") as handle:
        for scenario_id in ids:
            b_rows = arms["B"][scenario_id]
            handle.write(json.dumps({
                "scenarioId": scenario_id,
                "required": required[scenario_id],
                "primaryF": scenario_id in primary,
                "emptyF": scenario_id in empty,
                "solverFeasibleNonemptyF": scenario_id in feasible,
                "trackFStatus": solvers[scenario_id]["trackF"]["status"],
                "trackPStatus": solvers[scenario_id]["trackP"]["status"],
                "ruleVerified": rule_arm[scenario_id][0]["verified"],
                "ruleOutcome": rules[scenario_id]["outcome"],
                "bMeanVerified": mean([row["verified"] for row in b_rows]),
                "bFullRate": mean([1 if row["verdict"] == "PASS" and row["verified"] == required[scenario_id] else 0 for row in b_rows]),
                "productVerified": products[scenario_id]["verified"],
                "productOutcome": products[scenario_id]["outcome"],
                "productEligible": products[scenario_id]["eligibleCount"],
                "intention": hidden[scenario_id].get("intention"),
            }) + "\n")
    with (analysis / "trials.jsonl").open("w", encoding="utf-8") as handle:
        for scenario_id in ids:
            for trial in trials_by[scenario_id]:
                handle.write(json.dumps({
                    "scenarioId": scenario_id,
                    "trial": trial["trial"],
                    "nestedWithinScenario": True,
                    "outcome": trial["outcome"],
                    "selectionReason": trial["selectionReason"],
                    "bestVerifiedOriginal": trial.get("bestVerifiedOriginal"),
                    "selectedVerified": trial.get("selectedVerified"),
                    "apiCalls": trial.get("apiCalls"),
                    "inputTokens": trial.get("inputTokens"),
                    "outputTokens": trial.get("outputTokens"),
                    "runtimeMs": trial.get("runtimeMs"),
                    "A": arm_row(trial["candidates"]["A"]),
                    "B": arm_row(trial["candidates"]["B"]),
                    "C": arm_row(trial["candidates"]["C"]),
                }) + "\n")

    skips = []
    for scenario_id in ids:
        for trial in trials_by[scenario_id]:
            for source in ("B", "C"):
                candidate = trial["candidates"][source]
                if candidate["status"] == "skipped" or candidate["status"] in {"invalid_response", "provider_error", "no_candidate"}:
                    skips.append({
                        "scenarioId": scenario_id,
                        "trial": trial["trial"],
                        "arm": source,
                        "status": candidate["status"],
                        "reason": candidate.get("reason"),
                    })
    (DATA / "failure-skip-log.json").write_text(json.dumps(skips, indent=2) + "\n", encoding="utf-8")
    (DATA / "reference-joined.json").write_text(json.dumps({
        "trackF": [
            {
                "scenarioId": scenario_id,
                "status": solvers[scenario_id]["trackF"]["status"],
                "nativeStatus": solvers[scenario_id]["trackF"].get("nativeStatus"),
                "coverage": solvers[scenario_id]["trackF"].get("assignmentCount"),
                "reason": solvers[scenario_id]["trackF"].get("reason"),
                "domainReason": solvers[scenario_id]["trackF"].get("domainReason"),
                "qualityStatus": (solvers[scenario_id]["trackF"].get("lexicographic") or {}).get("status"),
                "qualityReason": (solvers[scenario_id]["trackF"].get("lexicographic") or {}).get("reason"),
                "ruleOutcome": rules[scenario_id]["outcome"],
                "ruleVerified": rule_arm[scenario_id][0]["verified"],
            }
            for scenario_id in ids
        ],
        "trackP": product_rows,
    }, indent=2) + "\n", encoding="utf-8")
    (DATA / "contract-comparison.json").write_text(json.dumps({
        "classes": dict(classes),
        "trackFRequiredSum": sum(row["trackFRequired"] for row in contracts),
        "trackPEligibleSum": sum(row["trackPEligible"] or 0 for row in contracts),
        "trackFOptimalCoverageSum": sum(row["trackFCoverage"] or 0 for row in contracts if row["trackFStatus"] == "OPTIMAL"),
        "trackPOptimalCoverageSum": sum(row["trackPCoverage"] or 0 for row in contracts if row["trackPStatus"] == "OPTIMAL"),
        "scenarios": contracts,
    }, indent=2) + "\n", encoding="utf-8")

    summary = {
        "scenarios": len(ids),
        "trials": sum(len(rows) for rows in trials_by.values()),
        "completeTrials": sum(1 for rows in trials_by.values() for trial in rows if trial.get("complete")),
        "primaryF": len(primary),
        "emptyF": empty,
        "solverFeasibleNonemptyF": len(feasible),
        "solverResolvedF": len(resolved),
        "ruleOutcome": dict(Counter(rule["outcome"] for rule in rules.values())),
        "arms": summaries,
        "trialOutcome": dict(outcome),
        "selectedSource": {str(key): value for key, value in selection.items()},
        "bestVerifiedOriginal": {str(key): value for key, value in best.items()},
        "bCoverageRescuesOfA": rescue,
        "bStrictQualityImprovementsAtFullCoverage": b_strict,
        "cQualityImprovements": c_quality,
        "cCoverageRescues": c_rescue,
        "feasibilityClaims": dict(claims),
        "feasibilityAgreement": claim_agree,
        "product": {
            "outcome": dict(Counter(row["outcome"] for row in products.values())),
            "verifiedSum": sum(row["verified"] for row in products.values()),
            "selectedSum": sum(row["selectedCount"] for row in products.values()),
            "eligibleSum": sum(row["eligibleCount"] for row in products.values()),
            "primaryP": sum(1 for row in product_rows if 1 <= row["eligible"] <= 100 and row["referenceStatus"] != "PRODUCT_SCOPE_REJECTED"),
            "exactGaps": len(gaps),
            "gapSum": sum(gaps),
            "exactMatches": sum(1 for gap in gaps if gap == 0),
        },
        "quality": {
            "status": dict(Counter(row.get("qualityStatus") for row in quality.values())),
            "definedComparisons": len(quality_compare),
            "minutesEqual": sum(1 for row in quality_compare if row["minutesEqual"]),
            "bufferEqual": sum(1 for row in quality_compare if row["bufferEqual"]),
        },
        "ledger": ledger,
        "attempts": {
            "files": len(attempts),
            "http": dict(Counter(record.get("httpStatus") for record in attempts)),
            "transient": sum(1 for record in attempts if record.get("transient")),
            "inputTokens": input_tokens,
            "outputTokens": output_tokens,
            "cachedInputTokens": cached,
            "successfulMissingUsage": missing_usage,
            "secretHits": secret_hits,
            "bOriginalPlansLeaks": b_leak,
            "forbiddenPromptHits": forbidden_hits,
        },
        "latencyMs": {
            "min": latency[0],
            "p50": percentile(0.5),
            "p90": percentile(0.9),
            "max": latency[-1],
        },
        "contractClasses": dict(classes),
        "searchFailed": sum(1 for rule in rules.values() if rule["outcome"] == "SEARCH_FAILED"),
        "ruleNodesAtLimit": sum(1 for rule in rules.values() if rule["searchNodes"] >= rule["searchNodeLimit"]),
    }
    (DATA / "descriptive-summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "trials": summary["trials"],
        "primaryF": summary["primaryF"],
        "arms": {name: value["primaryF"] for name, value in summaries.items()},
        "product": summary["product"],
        "quality": summary["quality"],
        "attempts": summary["attempts"],
        "selection": summary["selectedSource"],
        "rescues": rescue,
        "bQuality": b_strict,
        "cQuality": c_quality,
        "agreement": claim_agree,
        "contract": dict(classes),
        "latency": summary["latencyMs"],
    }, indent=2))


if __name__ == "__main__":
    main()
