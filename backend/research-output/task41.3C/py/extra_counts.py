import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "data"
summary = json.loads((root / "descriptive-summary.json").read_text(encoding="utf-8"))
for name in ("A", "B", "C"):
    arm = summary["arms"][name]
    print(name, "reason", arm["reason"])
    print(name, "status", arm["status"])
    print(name, "verdict", arm["dateVerdict"])
    print(name, "violations", arm["violations"])
    print(name, "feasible", arm["solverFeasibleNonemptyF"])

sol = root.parents[1] / "task41.3B" / "data" / "solver"
bad = []
for path in (root / "trials").glob("P3G-*/trial-*.json"):
    trial = json.loads(path.read_text(encoding="utf-8"))
    claim = trial["candidates"]["B"].get("feasibilityClaim")
    status = json.loads((sol / f"{trial['scenarioId']}.json").read_text(encoding="utf-8"))["trackF"]["status"]
    if claim and status in {"OPTIMAL", "INFEASIBLE"}:
        expected = "FEASIBLE" if status == "OPTIMAL" else "INFEASIBLE"
        if claim != expected:
            bad.append((trial["scenarioId"], trial["trial"], claim, expected, trial["candidates"]["B"]["reason"], trial["candidates"]["B"]["verdict"]))
print("disagreements", bad)

products = [json.loads(path.read_text(encoding="utf-8")) for path in (root / "trackp").glob("P3G-*.json")]
primary = [row for row in products if 1 <= row["eligibleCount"] <= 100]
fractions = [row["verified"] / row["eligibleCount"] for row in primary]
print("primaryP", len(primary), "mean", sum(fractions) / len(fractions), "pooled", sum(row["verified"] for row in primary), sum(row["eligibleCount"] for row in primary))
print("product verdict", Counter(row.get("dateVerdict") for row in products))
print("full", Counter(row.get("fullOutcome") for row in products))
print("partial", Counter(row.get("partialOutcome") for row in products))
print("probes", Counter(row.get("partialProbes") for row in products))
print("budget", sum(1 for row in products if row.get("budgetReached")))

rules = [json.loads(path.read_text(encoding="utf-8")) for path in (root / "rule").glob("P3G-*.json")]
print("nodes", sum(row["searchNodes"] for row in rules), "max", max(row["searchNodes"] for row in rules), "runtime", sum(row["runtimeMs"] for row in rules))
print("product runtime", sum(row["runtimeMs"] for row in products))

quality = [json.loads(path.read_text(encoding="utf-8")) for path in (root / "trackp-quality").glob("P3G-*.json")]
optimal = [row for row in quality if row.get("qualityStatus") == "OPTIMAL"]
print("optimal", len(optimal))
print("product defined", sum(1 for row in optimal if (row.get("productQuality") or {}).get("minRemainingMinutes") is not None))
print("solver defined", sum(1 for row in optimal if (row.get("quality") or {}).get("minRemainingMinutes") is not None))
print("zero coverage optimal", sum(1 for row in optimal if row.get("productVerified") == 0))

presence = {"B": {}, "C": {}}
for path in (root / "trials").glob("P3G-*/trial-*.json"):
    trial = json.loads(path.read_text(encoding="utf-8"))
    for source in ("B", "C"):
        for code in set(trial["candidates"][source].get("violationCodes") or []):
            presence[source].setdefault(code, set()).add(trial["scenarioId"])
print("scenarios with code", {source: {code: len(ids) for code, ids in codes.items()} for source, codes in presence.items()})

contracts = json.loads((root / "contract-comparison.json").read_text(encoding="utf-8"))
examples = {}
for row in contracts["scenarios"]:
    if row["scopeRejected"]:
        label = "scope_rejected"
    elif row["trackFDomain"] == "insufficient_information" or row["trackPDomain"] == "insufficient_information":
        label = "insufficient_information"
    elif not row["requiredSetsEqual"]:
        label = "required_sets_differ"
    elif row["productDatesAllZero"] and row["trackFRequired"]:
        label = "product_occupancy_leaves_no_date"
    elif row["trackFCoverage"] == row["trackPCoverage"]:
        label = "same_proved_coverage"
    else:
        label = "product_optimum_below_track_f"
    examples.setdefault(label, row["scenarioId"])
print("examples", examples)
print("sums", contracts["trackFRequiredSum"], contracts["trackPEligibleSum"], contracts["trackFOptimalCoverageSum"], contracts["trackPOptimalCoverageSum"])
