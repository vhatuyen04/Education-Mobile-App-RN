# Task 41.3C MCP acceptance

These checks are engineering acceptance checks. They do not test a recovery hypothesis, and they do not call a model. The record is `data/mcp-acceptance.json`.

## E1 payload parity

The frozen `smartgoal-research` server accepts case identifiers `C01` through `C42`. A holdout call for `P3G-001` returns `INVALID_INPUT`. That is a schema limit of the frozen fixture server. It is not a verified-coverage result of zero.

On historical fixture `C01`, the direct dispatch and the frozen MCP dispatch returned equal payloads.

The Phase 3G check used a research-only stdio server. It serves the 100 holdout tasks through the same `dispatch` as the runner, and it refuses `prepare_recovery_application`. For `get_recovery_context`, `generate_rule_recovery_plan`, and `verify_recovery_plan`, all 100 scenarios matched the direct payloads. The mismatch count is 0. Hidden references were not part of the planning context. The verifier input was the Rule assignment when one existed, and an empty assignment list otherwise.

## E2, E3, and E4

`execute.ts` does not call `prepare_recovery_application` and does not insert a recovery move. No user goal was changed.

The negotiated protocol revision was read from the client field `_negotiatedProtocolVersion`. Both the frozen server and the Phase 3G transport negotiated `2025-11-25`. The transport was stdio. Package versions were `@modelcontextprotocol/client` 2.4.0, `@modelcontextprotocol/server` 2.4.0, and `@modelcontextprotocol/node` 2.1.2. The recorded revision is the negotiated value, not an entry inferred from the supported-revision list.

Archived provider requests were scanned for `sk-`, `Bearer `, and `OPENAI_API_KEY`. The scan found none. The API key was not written into the attempt files.

Payload parity is not evidence that MCP changes model reasoning. These checks replay tool operations.
