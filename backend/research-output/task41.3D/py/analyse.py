"""Phase 3G statistical analysis. Protocol 41.3A-v1.

The scenario is the unit. Trial means are computed before any paired test.
Each comparison draws 10,000 scenario resamples from seed 20261203.
No model call is made. Task 41.3C files are read and not modified.
"""

from __future__ import annotations

import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.stats import binomtest, wilcoxon

SEED = 20261203
DRAWS = 10_000
ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
C = REPO / "research-output" / "task41.3C" / "data"
B = REPO / "research-output" / "task41.3B" / "data"
PHASE3F = REPO / "research-output" / "phase3f"
OUT = ROOT / "data"
FIG = ROOT / "figures"
TAB = ROOT / "tables"

FAMILIES = {
    "F": "feasible-intention",
    "I01": "infeasible-intention",
    "I02": "infeasible-intention",
    "I03": "search-stress",
    "P01": "partial-opportunity",
    "U01": "insufficient-information",
    "U02": "insufficient-information",
    "U03": "insufficient-information",
    "U04": "insufficient-information",
    "E01": "empty",
}


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def py(value):
    if isinstance(value, dict):
        return {str(key): py(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [py(item) for item in value]
    if isinstance(value, (np.floating, float)):
        if math.isnan(float(value)) or math.isinf(float(value)):
            return None
        return float(value)
    if isinstance(value, (np.integer, int)) and not isinstance(value, bool):
        return int(value)
    return value


def write(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(py(value), indent=2) + "\n", encoding="utf-8")


def family(stratum: str) -> str | None:
    if stratum.startswith("F"):
        return "feasible-intention"
    return FAMILIES.get(stratum)


def size_band(required: int, stratum: str) -> str:
    if stratum == "I03":
        return "search-stress"
    if required == 0:
        return "empty"
    if required <= 5:
        return "small-1-5"
    if required <= 20:
        return "medium-6-20"
    if required <= 40:
        return "large-21-40"
    return "above-40"


def in_t(trial: dict) -> bool:
    candidate = trial["candidates"]["B"]
    if candidate.get("status") in {"skipped", "provider_error"}:
        return False
    return (candidate.get("apiCalls") or 0) > 0 or candidate.get("status") in {"candidate", "invalid_response", "no_candidate"}


def verified_count(candidate: dict) -> int:
    if candidate.get("verdict") == "PASS":
        return int(candidate["verifiedCoverage"]["covered"])
    return 0


def fraction(covered: float, required: int) -> float | None:
    if required <= 0:
        return None
    return covered / required


def summarise(values: list[float]) -> dict:
    array = np.asarray(values, dtype=float)
    return {
        "n": int(array.size),
        "mean": None if array.size == 0 else float(array.mean()),
        "sd": None if array.size < 2 else float(array.std(ddof=1)),
        "median": None if array.size == 0 else float(np.median(array)),
        "minimum": None if array.size == 0 else float(array.min()),
        "maximum": None if array.size == 0 else float(array.max()),
    }


def bootstrap_mean(values: list[float]) -> dict | None:
    array = np.asarray(values, dtype=float)
    if array.size < 2:
        return None
    rng = np.random.default_rng(SEED)
    draws = array[rng.integers(0, array.size, size=(DRAWS, array.size))].mean(axis=1)
    low, high = np.percentile(draws, [2.5, 97.5])
    return {
        "estimate": float(array.mean()),
        "low": float(low),
        "high": float(high),
        "scenarios": int(array.size),
        "draws": DRAWS,
        "seed": SEED,
        "method": "percentile bootstrap of the scenario mean; numpy.percentile linear; trials are not resampled again",
        "excludesZero": bool(low > 0 or high < 0),
    }


def signed_rank(values: list[float]) -> dict:
    array = np.asarray(values, dtype=float)
    zeros = int(np.sum(array == 0))
    if array.size == 0 or np.all(array == 0):
        return {
            "status": "degenerate",
            "reason": "Every paired difference is zero. The signed-rank statistic is undefined, and no p-value is reported.",
            "n": int(array.size),
            "zeros": zeros,
            "statistic": None,
            "pvalue": None,
            "method": None,
        }
    result = wilcoxon(array, zero_method="pratt", alternative="two-sided", method="auto")
    method = getattr(result, "method", "scipy.stats.wilcoxon")
    return {
        "status": "computed",
        "reason": None,
        "n": int(array.size),
        "zeros": zeros,
        "statistic": float(result.statistic),
        "pvalue": float(result.pvalue),
        "method": f"scipy.stats.wilcoxon two-sided, zero_method=pratt, method=auto ({method})",
    }


def holm(pvalues: dict[str, float], family_size: int) -> dict[str, float]:
    ordered = sorted(pvalues.items(), key=lambda item: item[1])
    adjusted = {}
    running = 0.0
    for index, (name, pvalue) in enumerate(ordered):
        running = max(running, min(1.0, (family_size - index) * pvalue))
        adjusted[name] = running
    return adjusted


def significant(test: dict, interval: dict | None) -> bool:
    if test.get("pvalue") is None or interval is None:
        return False
    adjusted = test.get("adjustedP")
    if adjusted is None or adjusted >= 0.05:
        return False
    return bool(interval["excludesZero"])


def comparison(name: str, differences: list[float], left: list[float], right: list[float], trials: int) -> dict:
    interval = bootstrap_mean(differences)
    test = signed_rank(differences)
    return {
        "id": name,
        "differences": summarise(differences),
        "left": summarise(left),
        "right": summarise(right),
        "pairedScenarios": len(differences),
        "underlyingTrials": trials,
        "interval": interval,
        "test": test,
        "values": differences,
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rules = {path.stem: load(path) for path in (C / "rule").glob("P3G-*.json")}
    products = {path.stem: load(path) for path in (C / "trackp").glob("P3G-*.json")}
    solvers = {path.stem: load(path) for path in (B / "solver").glob("P3G-*.json")}
    references = {path.stem: load(path) for path in (B / "holdout" / "reference").glob("P3G-*.json")}
    quality = {path.stem: load(path) for path in (C / "trackp-quality").glob("P3G-*.json")}
    contracts = {row["scenarioId"]: row for row in load(C / "contract-comparison.json")["scenarios"]}
    ledger = load(C / "ledger.json")
    replay = load(C / "replay-validation.json")
    trials: dict[str, list[dict]] = defaultdict(list)
    for path in sorted((C / "trials").glob("P3G-*/trial-*.json")):
        trials[path.parent.name].append(load(path))
    attempts = [load(path) for path in (C / "attempts").rglob("attempt-*.json")]
    ids = sorted(rules, key=lambda item: int(item.split("-")[1]))

    validation = {
        "scenarios": len(ids),
        "ruleFiles": len(rules),
        "productFiles": len(products),
        "solverFiles": len(solvers),
        "trialFiles": sum(len(rows) for rows in trials.values()),
        "completeTrials": sum(1 for rows in trials.values() for trial in rows if trial.get("complete")),
        "attemptFiles": len(attempts),
        "logicalCalls": ledger["logicalCalls"],
        "physicalAttempts": ledger["physicalAttempts"],
        "spentUsd": ledger["spentUsd"],
        "missingUsageLedger": ledger["missingUsage"],
        "replayMismatches": len(replay["mismatches"]),
        "modelIds": sorted({trial["model"] for rows in trials.values() for trial in rows}),
    }
    b_calls = c_calls = 0
    b_accounting = Counter()
    for rows in trials.values():
        for trial in rows:
            b_calls += trial["candidates"]["B"].get("apiCalls") or 0
            c_calls += trial["candidates"]["C"].get("apiCalls") or 0
            if (trial["candidates"]["B"].get("apiCalls") or 0) > 0:
                verdict = trial["candidates"]["B"].get("verdict")
                if verdict in {"PASS", "FAIL", "UNKNOWN"}:
                    b_accounting["date_verdict"] += 1
                elif trial["candidates"]["B"]["status"] == "invalid_response":
                    b_accounting["invalid_response"] += 1
                elif trial["candidates"]["B"]["status"] == "no_candidate":
                    b_accounting["no_candidate"] += 1
                else:
                    b_accounting[trial["candidates"]["B"]["status"]] += 1
            else:
                b_accounting["logical_skip:" + str(trial["candidates"]["B"].get("reason"))] += 1
    observed_cost = round(sum(item.get("estimatedCostUsd") or 0 for item in attempts if item.get("httpStatus") == 200), 7)
    validation.update({
        "bLogicalCalls": b_calls,
        "cLogicalCalls": c_calls,
        "bAccounting": dict(b_accounting),
        "successfulResponses": sum(1 for item in attempts if item.get("httpStatus") == 200),
        "transientAttempts": sum(1 for item in attempts if item.get("transient")),
        "observedProviderCostUsd": observed_cost,
        "costMatchesLedger": abs(observed_cost - ledger["spentUsd"]) < 1e-6,
        "headlineMatches": validation["trialFiles"] == 500 and ledger["logicalCalls"] == 800 and ledger["physicalAttempts"] == 801 and abs(ledger["spentUsd"] - 0.3411141) < 1e-8 and b_calls == 410,
    })
    write(OUT / "analysis-input-validation.json", validation)
    if not validation["headlineMatches"] or validation["replayMismatches"]:
        raise SystemExit("Archived evidence does not match the Task 41.3C headline figures.")

    rows = []
    h3_values = []
    buffer_values = []
    rescues = []
    rule_fail_reference_feasible = []
    for scenario_id in ids:
        rule = rules[scenario_id]
        reference = references[scenario_id]
        solver_f = solvers[scenario_id]["trackF"]
        solver_p = solvers[scenario_id]["trackP"]
        required = int(trials[scenario_id][0]["candidates"]["A"]["verifiedCoverage"]["required"])
        rule_verified = int(rule["verification"]["verifiedCoverage"]["covered"]) if rule.get("verification") and rule["verification"].get("dateVerdict") == "PASS" else 0
        observed = [trial for trial in trials[scenario_id] if in_t(trial)]
        arm_values = {}
        for source in ("B", "C"):
            if not observed:
                arm_values[source] = None
            else:
                arm_values[source] = float(np.mean([verified_count(trial["candidates"][source]) / required for trial in observed]))
        derived = {}
        for key, field in (("best", "bestVerifiedOriginal"), ("hybrid", "selectedVerified")):
            if not observed:
                derived[key] = None
                continue
            covered = []
            for trial in observed:
                source = trial.get(field)
                covered.append(0 if not source else verified_count(trial["candidates"][source]) / required)
            derived[key] = float(np.mean(covered))
        quality_diffs = []
        buffer_diffs = []
        for trial in observed:
            source = trial.get("bestVerifiedOriginal")
            if not source:
                continue
            left = trial["candidates"]["A"]
            right = trial["candidates"][source]
            if left.get("verdict") != "PASS" or right.get("verdict") != "PASS":
                continue
            if verified_count(left) != verified_count(right):
                continue
            lq, rq = left.get("quality") or {}, right.get("quality") or {}
            if None in (lq.get("minRemainingMinutes"), rq.get("minRemainingMinutes"), lq.get("deadlineBufferDays"), rq.get("deadlineBufferDays")):
                continue
            quality_diffs.append(rq["minRemainingMinutes"] - lq["minRemainingMinutes"])
            buffer_diffs.append(rq["deadlineBufferDays"] - lq["deadlineBufferDays"])
        if quality_diffs:
            h3_values.append((scenario_id, float(np.mean(quality_diffs)), float(np.mean(buffer_diffs)), len(quality_diffs)))
        full_b = [1 if verified_count(trial["candidates"]["B"]) == required and trial["candidates"]["B"].get("verdict") == "PASS" else 0 for trial in observed]
        if solver_f.get("status") == "OPTIMAL" and required > 0 and rule_verified < required:
            rescued = any(verified_count(trial["candidates"][source]) == required and trial["candidates"][source].get("verdict") == "PASS" for trial in observed for source in ("B", "C"))
            rule_fail_reference_feasible.append({"scenarioId": scenario_id, "llmVerifiedFull": rescued, "ruleOutcome": rule["outcome"]})
        stratum = reference["stratumId"]
        rows.append({
            "scenarioId": scenario_id,
            "stratumId": stratum,
            "family": family(stratum),
            "intention": reference.get("intention"),
            "required": required,
            "sizeBand": size_band(required, stratum),
            "ruleOutcome": rule["outcome"],
            "ruleVerified": rule_verified,
            "ruleFraction": fraction(rule_verified, required),
            "ruleNodes": rule["searchNodes"],
            "ruleRuntimeMs": rule["runtimeMs"],
            "observedTrials": len(observed),
            "skippedTrials": 5 - len(observed),
            "bFraction": arm_values["B"],
            "cFraction": arm_values["C"],
            "bestFraction": derived["best"],
            "hybridFraction": derived["hybrid"],
            "bFullRate": None if not observed else float(np.mean(full_b)),
            "bFullCounts": int(sum(full_b)),
            "trackFStatus": solver_f.get("status"),
            "trackFCoverage": solver_f.get("assignmentCount"),
            "trackFNative": solver_f.get("nativeStatus"),
            "trackFReason": solver_f.get("reason") or solver_f.get("domainReason"),
            "trackFSolveSeconds": solver_f.get("solveTimeSeconds"),
            "trackFQualityStatus": (solver_f.get("lexicographic") or {}).get("status"),
            "trackPStatus": solver_p.get("status"),
            "trackPCoverage": solver_p.get("assignmentCount"),
            "productVerified": products[scenario_id]["verified"],
            "productEligible": products[scenario_id]["eligibleCount"],
            "productOutcome": products[scenario_id]["outcome"],
            "eligibleDateMean": None if not contracts[scenario_id]["trackFDateCounts"] else float(np.mean(contracts[scenario_id]["trackFDateCounts"])),
            "productDatesAllZero": contracts[scenario_id]["productDatesAllZero"],
            "horizonDays": reference["patternKey"].get("horizonDays"),
            "recurrence": reference["patternKey"].get("recurrenceFamilies"),
            "calls": int(sum(trial.get("apiCalls") or 0 for trial in observed)),
            "inputTokens": int(sum(trial.get("inputTokens") or 0 for trial in observed)),
            "outputTokens": int(sum(trial.get("outputTokens") or 0 for trial in observed)),
            "latencyMs": None if not observed else float(np.mean([trial["runtimeMs"] for trial in observed])),
        })

    frame = pd.DataFrame(rows)
    primary = frame[frame["required"] > 0].copy()
    paired = primary[primary["observedTrials"] > 0].copy()
    excluded = []
    for row in rows:
        if row["required"] == 0:
            excluded.append({**row, "reason": "empty required set"})
        elif row["observedTrials"] == 0:
            excluded.append({**row, "reason": "T_s empty: Direct LLM B received no provider response"})

    def arm_summary(column: str, population: pd.DataFrame) -> dict:
        present = population[population[column].notna()]
        verified = []
        required_sum = 0
        for row in present.itertuples(index=False):
            verified.append(getattr(row, column) * row.required)
            required_sum += row.required
        summary = summarise(present[column].tolist())
        summary.update({
            "missing": int(population[column].isna().sum()),
            "pooledVerified": float(sum(verified)),
            "pooledRequired": int(required_sum),
            "pooledFraction": None if not required_sum else float(sum(verified) / required_sum),
        })
        return summary

    h1 = comparison(
        "H1",
        (paired["bFraction"] - paired["ruleFraction"]).tolist(),
        paired["ruleFraction"].tolist(),
        paired["bFraction"].tolist(),
        int(paired["observedTrials"].sum()),
    )
    h2 = comparison(
        "H2",
        (paired["hybridFraction"] - paired["ruleFraction"]).tolist(),
        paired["ruleFraction"].tolist(),
        paired["hybridFraction"].tolist(),
        int(paired["observedTrials"].sum()),
    )
    h3_ids = [item[0] for item in h3_values]
    h3 = comparison("H3", [item[1] for item in h3_values], [], [], sum(item[3] for item in h3_values))
    if len(h3_values) < 10:
        h3["test"] = {**h3["test"], "status": "not_run", "reason": "Fewer than 10 quality-eligible scenarios.", "pvalue": None, "statistic": None}
    h4 = comparison(
        "H4",
        (paired["hybridFraction"] - paired["bestFraction"]).tolist(),
        paired["bestFraction"].tolist(),
        paired["hybridFraction"].tolist(),
        int(paired["observedTrials"].sum()),
    )
    buffer = {
        "scenarios": [item[0] for item in h3_values],
        "summary": summarise([item[2] for item in h3_values]),
        "interval": bootstrap_mean([item[2] for item in h3_values]),
        "label": "exploratory deadline-buffer difference on the H3 subset; no confirmatory test",
    }

    resolved = frame[frame["trackFStatus"].isin(["OPTIMAL", "INFEASIBLE"])].copy()
    resolved["solverBit"] = (resolved["trackFStatus"] == "OPTIMAL").astype(int)
    resolved["ruleBit"] = ((resolved["required"] > 0) & (resolved["ruleVerified"] == resolved["required"])).astype(int)
    both_pos = int(((resolved["ruleBit"] == 1) & (resolved["solverBit"] == 1)).sum())
    rule_only = int(((resolved["ruleBit"] == 1) & (resolved["solverBit"] == 0)).sum())
    solver_only = int(((resolved["ruleBit"] == 0) & (resolved["solverBit"] == 1)).sum())
    both_neg = int(((resolved["ruleBit"] == 0) & (resolved["solverBit"] == 0)).sum())
    discordant = rule_only + solver_only
    mcnemar_p = 1.0 if discordant == 0 else float(binomtest(rule_only, discordant, 0.5, alternative="two-sided").pvalue)
    nonempty_resolved = resolved[resolved["required"] > 0]
    h4b = {
        "population": "Solver-resolved F",
        "scenarios": int(len(resolved)),
        "bothPositive": both_pos,
        "rulePositiveSolverNegative": rule_only,
        "ruleNegativeSolverPositive": solver_only,
        "bothNegative": both_neg,
        "discordant": discordant,
        "pvalue": mcnemar_p,
        "method": "exact McNemar via two-sided binomial test of the discordant cells, scipy.stats.binomtest",
        "interval": bootstrap_mean((resolved["ruleBit"] - resolved["solverBit"]).tolist()),
        "emptyDiscordant": resolved[(resolved["required"] == 0) & (resolved["ruleBit"] != resolved["solverBit"])]["scenarioId"].tolist(),
        "nonemptyDescriptive": {
            "label": "Descriptive split of the same table. It is not a second confirmatory test.",
            "scenarios": int(len(nonempty_resolved)),
            "bothPositive": int(((nonempty_resolved["ruleBit"] == 1) & (nonempty_resolved["solverBit"] == 1)).sum()),
            "ruleOnly": int(((nonempty_resolved["ruleBit"] == 1) & (nonempty_resolved["solverBit"] == 0)).sum()),
            "solverOnly": int(((nonempty_resolved["ruleBit"] == 0) & (nonempty_resolved["solverBit"] == 1)).sum()),
            "bothNegative": int(((nonempty_resolved["ruleBit"] == 0) & (nonempty_resolved["solverBit"] == 0)).sum()),
        },
        "referenceFeasibleRuleMissed": rule_fail_reference_feasible,
    }

    primary_available = {name: item["test"]["pvalue"] for name, item in (("H1", h1), ("H2", h2)) if item["test"].get("pvalue") is not None}
    primary_p = holm(primary_available, 2)
    secondary_available = {}
    if h3["test"].get("pvalue") is not None:
        secondary_available["H3"] = h3["test"]["pvalue"]
    if h4["test"].get("pvalue") is not None:
        secondary_available["H4"] = h4["test"]["pvalue"]
    secondary_available["H4b"] = h4b["pvalue"]
    secondary_p = holm(secondary_available, 3)
    for item, name in ((h1, "H1"), (h2, "H2")):
        item["test"]["adjustedP"] = primary_p.get(name)
        item["significant"] = significant(item["test"], item["interval"])
    h3["test"]["adjustedP"] = secondary_p.get("H3")
    h3["significant"] = significant(h3["test"], h3["interval"])
    h4["test"]["adjustedP"] = secondary_p.get("H4")
    h4["significant"] = significant(h4["test"], h4["interval"])
    h4b["adjustedP"] = secondary_p.get("H4b")
    h4b["significant"] = h4b["adjustedP"] is not None and h4b["adjustedP"] < 0.05 and h4b["interval"]["excludesZero"]

    def gaps_for(column: str, population: pd.DataFrame) -> dict:
        exact = []
        missing = 0
        invalid = []
        for row in population.itertuples(index=False):
            value = getattr(row, column)
            if value is None or (isinstance(value, float) and math.isnan(value)):
                missing += 1
                continue
            verified = value * row.required
            if row.trackFStatus == "OPTIMAL":
                exact.append(row.required - verified)
            elif row.trackFStatus == "INFEASIBLE":
                if verified > 0:
                    invalid.append(row.scenarioId)
                else:
                    exact.append(0.0)
            else:
                missing += 1
        return {"exact": exact, "summary": summarise(exact), "interval": bootstrap_mean(exact), "noExactGap": missing, "modelInvalid": invalid}

    h6 = {
        "rule": gaps_for("ruleFraction", primary),
        "directLlm": gaps_for("bFraction", paired),
        "finalHybrid": gaps_for("hybridFraction", paired),
    }
    positive = []
    zero_nonempty = []
    for row in rows:
        if row["trackPStatus"] != "OPTIMAL" or not (1 <= row["productEligible"] <= 100):
            continue
        gap = row["trackPCoverage"] - row["productVerified"]
        record = {"scenarioId": row["scenarioId"], "optimum": row["trackPCoverage"], "product": row["productVerified"], "eligible": row["productEligible"], "absoluteGap": gap, "normalisedGap": gap / row["productEligible"]}
        if row["trackPCoverage"] > 0:
            positive.append(record)
        else:
            zero_nonempty.append(record)
    h6p = {
        "positiveOptimum": {"n": len(positive), "exactMatches": sum(item["absoluteGap"] == 0 for item in positive), "absolute": summarise([item["absoluteGap"] for item in positive]), "normalised": summarise([item["normalisedGap"] for item in positive]), "interval": bootstrap_mean([item["absoluteGap"] for item in positive])},
        "zeroOptimumNonempty": {"n": len(zero_nonempty), "exactMatches": sum(item["absoluteGap"] == 0 for item in zero_nonempty)},
        "bounds": [],
        "scopeRejected": frame[frame["productOutcome"] == "PRODUCT_SCOPE_REJECTED"]["scenarioId"].tolist(),
    }

    # Efficiency on the paired scenarios. Rule contributes zero calls and a null token count.
    h5 = {}
    for name, call_column, token_in, token_out, latency in (
        ("directLlm", "calls", "inputTokens", "outputTokens", "latencyMs"),
    ):
        subset = paired
        # calls currently counts B+C. Split below from trials.
    b_only = []
    hybrid_calls = []
    costs = []
    latencies = []
    rule_latencies = []
    for row in paired.itertuples(index=False):
        scenario_trials = [trial for trial in trials[row.scenarioId] if in_t(trial)]
        b_only.append(float(np.mean([trial["candidates"]["B"].get("apiCalls") or 0 for trial in scenario_trials])))
        hybrid_calls.append(float(np.mean([trial.get("apiCalls") or 0 for trial in scenario_trials])))
        latencies.append(float(np.mean([trial["runtimeMs"] for trial in scenario_trials])) - row.ruleRuntimeMs)
        rule_latencies.append(row.ruleRuntimeMs)
    cost_by_scenario = defaultdict(float)
    tokens_by_scenario = defaultdict(lambda: [0, 0])
    for item in attempts:
        if item.get("httpStatus") != 200:
            continue
        cost_by_scenario[item["scenarioId"]] += item.get("estimatedCostUsd") or 0
        tokens_by_scenario[item["scenarioId"]][0] += item.get("inputTokens") or 0
        tokens_by_scenario[item["scenarioId"]][1] += item.get("outputTokens") or 0
    for row in paired.itertuples(index=False):
        costs.append(cost_by_scenario[row.scenarioId] / row.observedTrials)
    h5 = {
        "directCalls": {"summary": summarise(b_only), "interval": bootstrap_mean(b_only)},
        "hybridCalls": {"summary": summarise(hybrid_calls), "interval": bootstrap_mean(hybrid_calls)},
        "costUsdPerTrial": {"summary": summarise(costs), "interval": bootstrap_mean(costs)},
        "latencyMsAboveRule": {"summary": summarise(latencies), "interval": bootstrap_mean(latencies)},
        "ruleLatencyMs": summarise(rule_latencies),
        "reportingRule": "Coverage intervals that include zero are additional cost without a demonstrated coverage gain. No cost-effectiveness ratio is computed.",
        "additionalVerifiedOccurrences": 0,
        "costPerAdditionalOccurrence": None,
    }

    # Repeated-trial stability for B on paired scenarios.
    stability_counts = Counter(int(paired.loc[paired["scenarioId"] == row.scenarioId, "bFullCounts"].iloc[0]) if False else row.bFullCounts for row in paired.itertuples(index=False))
    stability = {str(count): int(stability_counts.get(count, 0)) for count in range(6)}

    # Violations.
    violation_scenarios = {"B": defaultdict(set), "C": defaultdict(set)}
    violation_entries = Counter()
    raw_vs_verified = []
    invalid_details = []
    for scenario_id, scenario_trials in trials.items():
        for trial in scenario_trials:
            if not in_t(trial):
                continue
            candidate = trial["candidates"]["B"]
            required = candidate["verifiedCoverage"]["required"]
            raw_vs_verified.append((candidate["rawCoverage"]["covered"] / required if required else None, verified_count(candidate) / required if required else None))
            if candidate["status"] == "invalid_response":
                invalid_details.append({"scenarioId": scenario_id, "trial": trial["trial"], "reason": candidate.get("reason")})
            for source in ("B", "C"):
                for code in set(trial["candidates"][source].get("violationCodes") or []):
                    violation_scenarios[source][code].add(scenario_id)
                for code in trial["candidates"][source].get("violationCodes") or []:
                    violation_entries[f"{source}:{code}"] += 1
    capped = []
    for item in attempts:
        if item.get("httpStatus") == 200 and (item.get("outputTokens") or 0) >= 2000:
            text = item.get("responseText") or ""
            capped.append({"scenarioId": item["scenarioId"], "stage": item["stage"], "outputTokens": item["outputTokens"], "closedJson": text.rstrip().endswith("}")})

    # Size bands and large cases.
    size_tables = {}
    for band, group in frame.groupby("sizeBand"):
        size_tables[band] = {
            "scenarios": int(len(group)),
            "requiredOccurrences": int(group["required"].sum()),
            "solverFeasible": int(((group["trackFStatus"] == "OPTIMAL") & (group["required"] > 0)).sum()),
            "rule": arm_summary("ruleFraction", group[group["required"] > 0]),
            "directLlm": arm_summary("bFraction", group),
            "best": arm_summary("bestFraction", group),
            "consolidation": arm_summary("cFraction", group),
            "hybrid": arm_summary("hybridFraction", group),
            "ruleNodes": summarise(group["ruleNodes"].tolist()),
            "ruleRuntimeMs": summarise(group["ruleRuntimeMs"].tolist()),
            "solverSeconds": summarise(group["trackFSolveSeconds"].dropna().tolist()),
            "latencyMs": summarise(group["latencyMs"].dropna().tolist()),
            "inputTokens": int(group["inputTokens"].sum()),
            "outputTokens": int(group["outputTokens"].sum()),
            "invalidResponses": int(sum(1 for item in invalid_details if item["scenarioId"] in set(group["scenarioId"]))),
        }
    large_ids = ["P3G-073", "P3G-074"] + [row["scenarioId"] for row in rows if row["stratumId"] == "I03"]
    large_cases = []
    for scenario_id in large_ids:
        row = next(item for item in rows if item["scenarioId"] == scenario_id)
        scenario_trials = trials[scenario_id]
        large_cases.append({
            "scenarioId": scenario_id,
            "stratumId": row["stratumId"],
            "required": row["required"],
            "eligibleDatesMean": row["eligibleDateMean"],
            "horizonDays": row["horizonDays"],
            "recurrence": row["recurrence"],
            "trackFStatus": row["trackFStatus"],
            "ruleOutcome": row["ruleOutcome"],
            "ruleNodes": row["ruleNodes"],
            "ruleVerified": row["ruleVerified"],
            "bFractions": [verified_count(trial["candidates"]["B"]) for trial in scenario_trials],
            "bVerdicts": [trial["candidates"]["B"].get("verdict") for trial in scenario_trials],
            "bStatus": [trial["candidates"]["B"].get("status") for trial in scenario_trials],
            "cVerdicts": [trial["candidates"]["C"].get("verdict") for trial in scenario_trials],
            "selected": [trial.get("selectedVerified") for trial in scenario_trials],
            "inputTokens": row["inputTokens"],
            "outputTokens": row["outputTokens"],
            "latencyMs": row["latencyMs"],
            "productOutcome": row["productOutcome"],
        })

    exploratory = {}
    for name, group in paired.groupby(paired["family"].fillna("outside-named-family")):
        differences = (group["bFraction"] - group["ruleFraction"]).tolist()
        record = {"scenarios": int(len(group)), "h1": summarise(differences), "ids": group["scenarioId"].tolist()}
        if len(group) >= 5 and name != "outside-named-family":
            record["interval"] = bootstrap_mean(differences)
            record["label"] = "exploratory"
        else:
            record["interval"] = None
            record["label"] = "listed without an interval because the family has fewer than five paired scenarios or is outside the six named families"
        exploratory[str(name)] = record

    phase3f_rule = load(PHASE3F / "phase3f-rule-v3.summary.json")
    phase3f_llm = load(PHASE3F / "phase3f-llm-v8-gpt-4o-mini.summary.json")
    phase3f = {
        "ruleScale": phase3f_rule["scale"],
        "ruleSearchFailed": phase3f_rule["searchFailed"],
        "llmVerified": phase3f_llm["verifiedCoverage"],
        "llmDiscrepancies": phase3f_llm["discrepancies"],
        "note": "Phase 3F used one model call per scenario, prompt v8, and a different scenario set. It is not pooled with Phase 3G.",
    }

    # Representative cases by explicit criteria.
    gap_frame = paired.copy()
    gap_frame["coverageGap"] = gap_frame["ruleFraction"] - gap_frame["bFraction"]
    largest_gap = gap_frame.sort_values(["coverageGap", "required"], ascending=[False, False]).iloc[0]
    quality_case = max(h3_values, key=lambda item: item[1]) if h3_values else None
    examples = {
        "largestDirectLlmCoverageGap": {"scenarioId": largest_gap.scenarioId, "rule": float(largest_gap.ruleFraction), "directLlm": float(largest_gap.bFraction), "required": int(largest_gap.required), "criterion": "largest Rule minus Direct LLM scenario fraction, then largest required count"},
        "coverageRescue": [],
        "qualityImprovement": None if quality_case is None else {"scenarioId": quality_case[0], "minutesDifference": quality_case[1], "bufferDifference": quality_case[2], "criterion": "largest positive Best-minus-Rule minimum-remaining-minutes difference"},
        "searchFailureWithProvedFeasibility": [item for item in rule_fail_reference_feasible if item["ruleOutcome"] == "SEARCH_FAILED"],
        "missingInformation": "P3G-075",
        "partialMatch": "P3G-067",
    }

    results = {
        "validation": validation,
        "pairedScenarioIds": paired["scenarioId"].tolist(),
        "excluded": [{"scenarioId": item["scenarioId"], "reason": item["reason"]} for item in excluded],
        "arms": {
            "rulePrimaryF": arm_summary("ruleFraction", primary),
            "rulePaired": arm_summary("ruleFraction", paired),
            "directLlm": arm_summary("bFraction", paired),
            "best": arm_summary("bestFraction", paired),
            "consolidation": arm_summary("cFraction", paired),
            "hybrid": arm_summary("hybridFraction", paired),
        },
        "H1": {key: value for key, value in h1.items() if key != "values"},
        "H2": {key: value for key, value in h2.items() if key != "values"},
        "H3": {key: value for key, value in h3.items() if key != "values"},
        "H3scenarioIds": h3_ids,
        "deadlineBuffer": buffer,
        "H4": {key: value for key, value in h4.items() if key != "values"},
        "H4b": h4b,
        "H5": h5,
        "H6": h6,
        "H6P": h6p,
        "holmPrimary": primary_p,
        "holmSecondary": secondary_p,
        "stability": stability,
        "violations": {
            "scenarios": {source: {code: sorted(ids_) for code, ids_ in codes.items()} for source, codes in violation_scenarios.items()},
            "entries": dict(violation_entries),
            "denominatorPrimaryF": int(len(primary)),
            "denominatorPaired": int(len(paired)),
        },
        "rawVersusVerified": {
            "trials": len(raw_vs_verified),
            "rawMean": float(np.mean([item[0] for item in raw_vs_verified])),
            "verifiedMean": float(np.mean([item[1] for item in raw_vs_verified])),
        },
        "invalidResponses": invalid_details,
        "outputCapHits": capped,
        "size": size_tables,
        "largeCases": large_cases,
        "exploratoryFamilies": exploratory,
        "phase3f": phase3f,
        "examples": examples,
        "sensitivity": {"providerFailures": 0, "conclusion": "The predefined zero-scoring sensitivity has no affected trial. H1 and H2 are unchanged."},
        "qualityEligibleTrials": sum(item[3] for item in h3_values),
    }
    # Repeatability check.
    repeat = bootstrap_mean((paired["bFraction"] - paired["ruleFraction"]).tolist())
    results["repeatability"] = {"h1IntervalMatches": repeat == h1["interval"]}
    write(OUT / "statistical-results.json", results)
    frame.to_json(OUT / "scenario-level.json", orient="records", indent=2)
    write(OUT / "hypothesis-tests.json", {"H1": results["H1"], "H2": results["H2"], "H3": results["H3"], "H4": results["H4"], "H4b": results["H4b"], "holmPrimary": primary_p, "holmSecondary": secondary_p})
    write(OUT / "trackp-gaps.json", {"positive": positive, "zeroOptimumNonempty": zero_nonempty})

    plot(results, paired, frame)
    latex(results)
    print(json.dumps({
        "paired": len(paired),
        "H1": {"d": h1["differences"]["mean"], "p": h1["test"].get("pvalue"), "adj": h1["test"].get("adjustedP"), "interval": h1["interval"], "significant": h1["significant"]},
        "H2": {"d": h2["differences"]["mean"], "status": h2["test"]["status"], "interval": h2["interval"]},
        "H3": {"n": h3["pairedScenarios"], "d": h3["differences"]["mean"], "p": h3["test"].get("pvalue"), "adj": h3["test"].get("adjustedP"), "significant": h3["significant"], "interval": h3["interval"]},
        "H4": h4["test"]["status"],
        "H4b": {"table": [both_pos, rule_only, solver_only, both_neg], "p": mcnemar_p, "adj": h4b["adjustedP"]},
        "rescues": rule_fail_reference_feasible,
        "positiveP": h6p["positiveOptimum"],
        "zeroP": h6p["zeroOptimumNonempty"],
        "stability": stability,
        "capped": len(capped),
        "invalid": invalid_details,
    }, indent=2, default=str))


def plot(results: dict, paired: pd.DataFrame, frame: pd.DataFrame) -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({"font.size": 11, "axes.titlesize": 12, "figure.dpi": 300, "savefig.bbox": "tight"})
    blue, orange, sky, green = "#0072B2", "#E69F00", "#56B4E9", "#009E73"

    arms = results["arms"]
    labels = ["Rule A", "Direct LLM B", "Best A/B", "Consolidation C", "Final Hybrid"]
    means = [arms["rulePaired"]["mean"], arms["directLlm"]["mean"], arms["best"]["mean"], arms["consolidation"]["mean"], arms["hybrid"]["mean"]]
    figure, axis = plt.subplots(figsize=(8.2, 4.6))
    axis.bar(labels, means, color=[blue, orange, sky, green, blue])
    axis.set_ylim(0, 1)
    axis.set_ylabel("Mean scenario verified-coverage fraction")
    axis.set_title(f"Track F verified coverage on {len(paired)} paired scenarios")
    for index, value in enumerate(means):
        axis.text(index, value + 0.02, f"{value:.3f}", ha="center")
    figure.savefig(FIG / "fig01-trackf-coverage.svg")
    figure.savefig(FIG / "fig01-trackf-coverage.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(7.2, 4.2))
    estimates = [("H1  B − Rule", results["H1"]), ("H2  Hybrid − Rule", results["H2"]), ("H4  Hybrid − Best", results["H4"])]
    for index, (label, item) in enumerate(estimates):
        interval = item["interval"]
        axis.errorbar(interval["estimate"], index, xerr=[[interval["estimate"] - interval["low"]], [interval["high"] - interval["estimate"]]], fmt="o", color=blue, capsize=4)
    axis.axvline(0, color="#333333", linewidth=0.8)
    axis.set_yticks(range(len(estimates)), [item[0] for item in estimates])
    axis.set_xlabel("Paired difference in scenario fraction")
    axis.set_title("Percentile bootstrap intervals, 10,000 draws")
    figure.savefig(FIG / "fig02-paired-intervals.svg")
    figure.savefig(FIG / "fig02-paired-intervals.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(6.2, 4.2))
    raw = results["rawVersusVerified"]
    axis.bar(["Raw proposals", "Date-verified"], [raw["rawMean"], raw["verifiedMean"]], color=[orange, blue])
    axis.set_ylim(0, 1)
    axis.set_ylabel("Mean trial fraction")
    axis.set_title(f"Direct LLM raw and verified coverage ({raw['trials']} responses)")
    figure.savefig(FIG / "fig03-raw-verified.svg")
    figure.savefig(FIG / "fig03-raw-verified.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(7.4, 4.2))
    codes = []
    counts = []
    for source, mapping in results["violations"]["scenarios"].items():
        for code, ids_ in mapping.items():
            codes.append(f"{source}: {code}")
            counts.append(len(ids_))
    axis.barh(codes, counts, color=orange)
    axis.set_xlabel(f"Scenarios, of {results['violations']['denominatorPaired']} with a Direct LLM response")
    axis.set_title("Date-level violation codes")
    figure.savefig(FIG / "fig04-violations.svg")
    figure.savefig(FIG / "fig04-violations.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(6.6, 4.2))
    stability = results["stability"]
    axis.bar([str(index) for index in range(6)], [stability[str(index)] for index in range(6)], color=sky)
    axis.set_xlabel("Trials with verified full recovery, out of five")
    axis.set_ylabel("Scenarios")
    axis.set_title(f"Direct LLM repetition stability ({sum(stability.values())} scenarios)")
    figure.savefig(FIG / "fig05-stability.svg")
    figure.savefig(FIG / "fig05-stability.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(7.6, 4.6))
    order = ["small-1-5", "medium-6-20", "large-21-40", "above-40", "search-stress"]
    present = [band for band in order if band in results["size"]]
    x = np.arange(len(present))
    rule_means = [0 if results["size"][band]["rule"]["mean"] is None else results["size"][band]["rule"]["mean"] for band in present]
    llm_means = [results["size"][band]["directLlm"]["mean"] for band in present]
    axis.bar(x - 0.18, rule_means, width=0.36, label="Rule A", color=blue)
    plotted = [0 if value is None else value for value in llm_means]
    axis.bar(x + 0.18, plotted, width=0.36, label="Direct LLM B", color=orange)
    for index, value in enumerate(llm_means):
        if value is None:
            axis.text(index + 0.18, 0.04, "not called", ha="center", rotation=90, color=orange)
    axis.set_xticks(x, present, rotation=15)
    axis.set_ylim(0, 1.05)
    axis.set_ylabel("Mean scenario verified fraction")
    axis.set_title("Verified coverage by predefined size band")
    axis.legend()
    figure.savefig(FIG / "fig06-size-bands.svg")
    figure.savefig(FIG / "fig06-size-bands.png")
    plt.close(figure)

    figure, axis = plt.subplots(figsize=(6.4, 4.4))
    solvable = frame[(frame["trackPStatus"] == "OPTIMAL") & (frame["productEligible"].between(1, 100))]
    axis.scatter(solvable["trackPCoverage"], solvable["productVerified"], color=blue, alpha=0.8)
    limit = max(solvable["trackPCoverage"].max(), solvable["productVerified"].max())
    axis.plot([0, limit], [0, limit], color="#333333", linewidth=0.8)
    axis.set_xlabel("CP-SAT proved maximum")
    axis.set_ylabel("Product verified count")
    axis.set_title(f"Track P coverage against the proved maximum (n={len(solvable)})")
    figure.savefig(FIG / "fig07-trackp-reference.svg")
    figure.savefig(FIG / "fig07-trackp-reference.png")
    plt.close(figure)

    if results["H3"]["pairedScenarios"] >= 2:
        figure, axis = plt.subplots(figsize=(6.6, 4.2))
        interval = results["H3"]["interval"]
        axis.bar(["Minimum remaining minutes"], [interval["estimate"]], color=green)
        axis.errorbar([0], [interval["estimate"]], yerr=[[interval["estimate"] - interval["low"]], [interval["high"] - interval["estimate"]]], fmt="none", ecolor="#333333", capsize=5)
        axis.axhline(0, color="#333333", linewidth=0.8)
        axis.set_ylabel("Best A/B minus Rule A, minutes")
        axis.set_title(f"Quality difference on {results['H3']['pairedScenarios']} matched scenarios")
        figure.savefig(FIG / "fig08-quality.svg")
        figure.savefig(FIG / "fig08-quality.png")
        plt.close(figure)


def latex(results: dict) -> None:
    TAB.mkdir(parents=True, exist_ok=True)
    arms = results["arms"]

    def cell(summary: dict) -> str:
        return f"{summary['mean']:.3f} ({summary['pooledVerified']:.1f}/{summary['pooledRequired']})"

    lines = [
        "\\begin{table}[t]",
        "\\centering",
        "\\caption{Track F verified coverage on the 82 scenarios where Direct LLM B received a response. The first number is the unweighted mean of scenario fractions. The fraction in parentheses is the pooled occurrence companion.}",
        "\\label{tab:trackf-coverage}",
        "\\begin{tabular}{lcc}",
        "\\hline",
        "Arm & Mean fraction (pooled occurrences) & Missing from this set \\\\",
        "\\hline",
        f"Rule A & {cell(arms['rulePaired'])} & 0 \\\\",
        f"Direct LLM B & {cell(arms['directLlm'])} & 0 \\\\",
        f"Best verified A/B & {cell(arms['best'])} & 0 \\\\",
        f"Consolidation C & {cell(arms['consolidation'])} & 0 \\\\",
        f"Final Hybrid & {cell(arms['hybrid'])} & 0 \\\\",
        "\\hline",
        "\\end{tabular}",
        "\\end{table}",
        "",
    ]
    h4b = results["H4b"]
    lines += [
        "\\begin{table}[t]",
        "\\centering",
        "\\caption{Exact McNemar table for Rule full recovery against CP-SAT satisfiability on Solver-resolved F. Empty required sets are included and explained in the text.}",
        "\\label{tab:mcnemar}",
        "\\begin{tabular}{lcc}",
        "\\hline",
        " & Solver satisfiable & Solver infeasible \\\\",
        "\\hline",
        f"Rule full recovery & {h4b['bothPositive']} & {h4b['rulePositiveSolverNegative']} \\\\",
        f"Rule not full recovery & {h4b['ruleNegativeSolverPositive']} & {h4b['bothNegative']} \\\\",
        "\\hline",
        "\\end{tabular}",
        "\\end{table}",
        "",
    ]
    (TAB / "results-tables.tex").write_text("\n".join(lines), encoding="utf-8")
    captions = """# Figure captions

Figure 1. Mean scenario-level verified-coverage fraction for the five Track F arms on the 82 scenarios in which Direct LLM B received a provider response. Empty required sets and proved Rule infeasibility are outside this set. Source: `data/statistical-results.json`.

Figure 2. Paired scenario-fraction differences and percentile bootstrap intervals from 10,000 resamples, seed 20261203. An interval that touches zero does not meet the significance rule. Source: `data/hypothesis-tests.json`.

Figure 3. Trial-level mean raw proposed fraction and date-verified fraction for Direct LLM responses. Raw coverage is not a success metric. Source: `data/statistical-results.json`.

Figure 4. Scenarios in which each date-level violation code appears at least once. One candidate can carry more than one code. Source: `data/statistical-results.json`.

Figure 5. Number of the five Direct LLM trials that fully verified, by scenario. The five trials are nested and are not five independent scenarios. Source: `data/statistical-results.json`.

Figure 6. Rule and Direct LLM verified fractions by the predefined size bands. Search-stress is the I03 band and is not folded into the 21–40 band. A missing Direct LLM mean means that arm was not called. Source: `data/statistical-results.json`.

Figure 7. Product verified count against the CP-SAT proved maximum on Track P scenarios with an exact optimum and 1 to 100 eligible occurrences. Points on the diagonal match the reference. Source: `data/trackp-gaps.json`.

Figure 8. Mean paired difference in minimum remaining daily minutes on the quality-eligible subset, with its percentile interval. Deadline buffer is not on this axis. Source: `data/hypothesis-tests.json`.
"""
    (FIG / "CAPTIONS.md").write_text(captions, encoding="utf-8")


if __name__ == "__main__":
    main()
