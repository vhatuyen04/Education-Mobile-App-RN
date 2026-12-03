"""Secondary Track P quality solves.

The frozen primary reference is read and left unchanged. A lexicographic model
is solved only when the product's verified count equals that proved maximum.
"""

from __future__ import annotations

import json
from pathlib import Path

from phase3g.common import dump
from phase3g.cpsat_reference import solve_track

ROOT = Path(__file__).resolve().parents[1]
PLANNER = ROOT.parent / "task41.3B" / "data" / "holdout" / "planner"
SOLVER = ROOT.parent / "task41.3B" / "data" / "solver"
PRODUCT = ROOT / "data" / "trackp"
OUT = ROOT / "data" / "trackp-quality"


def main() -> None:
    rows = []
    for path in sorted(PRODUCT.glob("P3G-*.json")):
        product = json.loads(path.read_text(encoding="utf-8"))
        frozen = json.loads((SOLVER / path.name).read_text(encoding="utf-8"))["trackP"]
        verified = product.get("verified") or 0
        proved = frozen.get("status") == "OPTIMAL"
        optimum = frozen.get("assignmentCount")
        record = {
            "scenarioId": product["scenarioId"],
            "productVerified": verified,
            "frozenStatus": frozen.get("status"),
            "frozenCoverage": optimum,
            "frozenNativeStatus": frozen.get("nativeStatus"),
            "domainReason": frozen.get("domainReason"),
        }
        if not proved or optimum is None or verified != optimum:
            record["qualityStatus"] = "NOT_COMPARED"
            record["reason"] = "coverage_differs_or_optimum_unproved"
        else:
            planner = json.loads((PLANNER / path.name).read_text(encoding="utf-8"))
            if planner["trackP"].get("scopeRejected"):
                record["qualityStatus"] = "NOT_COMPARED"
                record["reason"] = "product_scope_rejected"
            else:
                solved = solve_track(planner["snapshot"], planner["trackP"]["eligible"], planner["trackP"]["constraints"], "P", True)
                rerun_count = None if solved.get("assignments") is None else len(solved["assignments"])
                if solved.get("status") != frozen.get("status") or rerun_count != optimum:
                    record["qualityStatus"] = "PRIMARY_RERUN_DISAGREES"
                    record["rerunStatus"] = solved.get("status")
                    record["rerunCoverage"] = rerun_count
                else:
                    lex = solved.get("lexicographic") or {}
                    record.update({
                        "qualityStatus": lex.get("status"),
                        "qualityReason": lex.get("reason"),
                        "objectiveValue": lex.get("objectiveValue"),
                        "bestBound": lex.get("bestBound"),
                        "solveTimeSeconds": lex.get("solveTimeSeconds"),
                        "nativeStatus": lex.get("nativeStatus"),
                        "quality": lex.get("quality"),
                        "productQuality": product.get("quality"),
                    })
                print(product["scenarioId"], record["qualityStatus"], flush=True)
        rows.append(record)
        dump(OUT / path.name, record)
    dump(OUT / "summary.json", {"scenarios": rows})


if __name__ == "__main__":
    main()
