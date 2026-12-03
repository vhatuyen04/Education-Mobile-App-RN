# Phase 3G final findings

Phase 3G evaluated 100 previously unused synthetic scenarios under protocol `41.3A-v1`. Track F asks for a full assignment of every required occurrence. Track P asks for a maximum feasible subset under the product contract. The two results are not one percentage.

On Track F, Rule A verifies every nonempty instance that CP-SAT proves feasible (69/69) and proves the same 14 infeasible instances, with no search exhaustion. Direct LLM B, model `gpt-4o-mini-2024-07-18`, has a lower scenario-level verified fraction on the 82 scenarios where it was called: difference \(-0.105\), 95% interval \([-0.173, -0.046]\), Holm-adjusted \(p = 0.00315\). Final Hybrid matches Rule on every one of those scenarios. The equality is observed. It is not an equivalence proof. Consolidation adds no coverage after Best Verified A/B. No model trial rescues a feasible instance that the rule missed.

Best Verified A/B does increase minimum remaining minutes by 7.74 minutes on 66 matched-coverage scenarios. That secondary result meets the dual significance rule. On the same scenarios the deadline buffer is shorter. The model path adds about two calls, USD 0.34 in total, and several seconds of latency, and it adds no verified occurrence.

On Track P, the product heuristic matches the proved maximum on 44/44 positive optima and on 37/37 zero nonempty optima. Two scenarios above 100 eligible misses are rejected rather than truncated. Thirteen scenarios remain unsolved by the reference because a fact is missing.

The largest feasible instances are recovered by the rule and not by the model. The search-stress instances are infeasible and are proved quickly. Size alone does not decide difficulty. MCP reproduced the research tool payloads and recorded protocol revision `2025-11-25`. That is an engineering result, not a reasoning result.

These findings close the confirmatory analysis of Phase 3G. They are ready for Task 41.4. They are not yet the TDK report.
