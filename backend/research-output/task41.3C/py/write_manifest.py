"""Record hashes for the Task 41.3C execution manifest."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TASK = ROOT / "research-output" / "task41.3C"
BACKEND = ROOT

EXPECTED = {
    "research-output/task41.3A/PHASE_3G_PROTOCOL.md": "04b4c3eccc90a7cfb809d5a373da27268cac37a8d8e739bed94b5c6d215af9ba",
    "research-output/task41.3A/METRIC_DICTIONARY.md": "e74ad92ab1a1248979090113cde049cbb7c491e3cc5abc2a45f7ef30cfc79bc9",
    "research-output/task41.3A/STATISTICAL_ANALYSIS_PLAN.md": "284a992da5213c542e518766c793ed60962bd1a37e4fe6e4ad2c66c1d7faa1ad",
    "research-output/task41.3A/protocol-config.json": "51ece69209471b3883e84bdefb04b4f43abc255d4e04d00835aa50150c092970",
    "research-output/task41.3B/dataset-manifest.json": "7f7d72214c483f5e9bee86296075366479c840352be8d0e125fbed2f140d6e52",
    "src/research/rulePlanner.ts": "ae335e5ad93443fc574a59446811d5572616916faf6db60efa5f8012162a17ff",
    "src/goals/verifyRecoveryPlan.ts": "9bd71312fc7efbd75d22ae1155638aca5ff759128e1133ce8d8740cd67d5337e",
    "src/research/hybridRecovery.ts": "c369cb846d9c75548a2220b0e0a3fa1597e537401d305b70645d13fa33da2731",
    "src/research/llm/recoveryPrompt.ts": "0e22887d7f9f1e9bdabcdd1daff26789029e2a77dbd76ebedbafb1dc09f58b6c",
    "src/research/llm/llmClient.ts": "3894c098a65a566982d986b8906ac04626887966bbe4480287b6540a805b37b2",
    "src/goals/partialRecovery.ts": "70c135065914bfeaa7acbce3368fe1d86416f700bf1b26866a2fc7703bfe15ea",
    "src/goals/recoveryPlanning.ts": "e2d37fa9d4c3e2a11ae074607790988c52ab07586a0b4962b36dabbaccf70f63",
    "src/goals/recoveryContext.ts": "2d4ce568dd4c1591324b340974eb636d29ad14a1c3816137d39dd6c75e9bb511",
}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    checked = {}
    mismatches = []
    for relative, expected in EXPECTED.items():
        actual = digest(BACKEND / relative)
        checked[relative] = actual
        if actual != expected:
            mismatches.append(relative)
    docs = [
        "PREFLIGHT_VALIDATION.md",
        "EXPERIMENT_EXECUTION.md",
        "RUNNER_VALIDATION.md",
        "MCP_ACCEPTANCE_RESULTS.md",
        "DESCRIPTIVE_RESULTS.md",
        "RUN_INTEGRITY_REPORT.md",
    ]
    manifest = {
        "experiment": "41.3C",
        "protocolVersion": "41.3A-v1",
        "head": "f3395f29754d931ea4985004c628180903efe8b7",
        "frozenImplementation": "de511961e91046a1948fc24d95f1199a70535ad6",
        "datasetManifestSha256": EXPECTED["research-output/task41.3B/dataset-manifest.json"],
        "model": "gpt-4o-mini-2024-07-18",
        "priceVerifiedOn": "2026-12-03",
        "estimatedCostUsd": 0.3411141,
        "logicalCalls": 800,
        "physicalAttempts": 801,
        "trialsComplete": 500,
        "frozenHashesMatch": mismatches == [],
        "hashMismatches": mismatches,
        "frozenHashes": checked,
        "documentHashes": {name: digest(TASK / name) for name in docs},
    }
    target = TASK / "data" / "execution-manifest.json"
    target.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"mismatches": mismatches, "manifest": digest(target)}))


if __name__ == "__main__":
    main()
