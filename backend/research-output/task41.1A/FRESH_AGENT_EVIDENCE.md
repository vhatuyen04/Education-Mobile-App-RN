# External planning demonstrations — Study Mathematics Daily

This is the readable record of the external planning sessions examined in Task 41.1A-1. It replaces the earlier evidence index. The classification, timestamps, and limitations of that index are kept. No application source, historical experiment artefact, manifest, or database record was changed. No provider call and no recovery application was made for this review.

The chronological research results are in [EXPERIMENT_HISTORY.md](../EXPERIMENT_HISTORY.md). The push-up session is a different demonstration and is recorded in [UNSEEN_GOAL_EXPERIMENT.md](UNSEEN_GOAL_EXPERIMENT.md).

## Contents

1. [Why external planning was tried](#1-why-external-planning-was-tried)
2. [The scheduling problem](#2-the-scheduling-problem)
3. [Session chronology](#3-session-chronology)
4. [Verification-call accounting](#4-verification-call-accounting)
5. [Classification](#5-classification)
6. [What is established](#6-what-is-established)

## 1. Why external planning was tried

The historical LLM benchmark sends a frozen task JSON to a model and scores the reply with the date-level verifier. That is direct planning inside the research runner. It does not show whether an external assistant, talking to the product through MCP, can build a candidate from a live goal.

The protocol for the separate sessions therefore allowed two tools and forbade a third.

- `get_recovery_context` returns the progress snapshot and the eligible misses. Source inspection of [tools.ts](../../src/mcp/tools.ts) shows that this tool does not attach a rule-planner assignment list.
- `verify_recovery_plan` scores a candidate the agent has already written. It does not search for one.
- `generate_rule_recovery_plan` was forbidden. Calling it would have made the session a demonstration of the deterministic planner, which is what session `98d31c14` later did.

Independent planning, in this protocol, means the candidate is written before any rule-planner result and before any verification result. A new conversation does not by itself prove that the host withheld memory, project rules, or other chats. The instruction not to read previous conversations is an instruction. It is not evidence that the host obeyed it.

## 2. The scheduling problem

The facts in this section are the ones recorded for the applied confirmation and repeated, as the same seven assignments, for the separate session. The raw tool JSON of the separate session is not in the transcript. Dates below are not reconstructed beyond that recorded set.

Goal Study Mathematics Daily. Deadline 23 December 2026. Eleven misses in total.

The mathematics step occupies Monday to Saturday. Under that occupancy, the only dates not already taken by the mathematics step before the deadline are Sundays 6, 13, and 20 December 2026. Seven mathematics occurrences were missed. At most three of them can move, because a step cannot occur twice on one date and only three Sundays remain. Four mathematics misses cannot move under that occupancy.

Literature has four misses in the recorded account, and four open dates. The recorded candidate places all four.

| Step | Missed | Recovery |
|---|---|---|
| Study Mathematics | 2026-11-25 | 2026-12-06 |
| Study Mathematics | 2026-11-26 | 2026-12-13 |
| Study Mathematics | 2026-11-27 | 2026-12-20 |
| Study Literature | 2026-11-26 | 2026-12-07 |
| Study Literature | 2026-11-27 | 2026-12-08 |
| Study Literature | 2026-11-28 | 2026-12-09 |
| Study Literature | 2026-11-29 | 2026-12-10 |

If the occupancy above is the complete constraint set, seven is the maximum coverage for this instance: three mathematics recoveries plus four literature recoveries. That is a per-step capacity bound for these dates. It is not a proof that the product partial planner is optimal on other goals, and it is not a proof that another literature date could not have been chosen. Workload settings for the separate-session call are not in the preserved tool body. The assistant reported `PASS`.

What was applied is a different session. Session `98d31c14` called the rule planner, received `PASS` for these seven moves, and a person applied confirmation `cmx6zpsbc0001obc4ahzqzbfb`. A later replay of that consumed confirmation returned HTTP 409. The seven moves remained. No eighth move was written. The separate session `6ed01e21` did not call `prepare_recovery_application` and did not apply anything.

## 3. Session chronology

Short names are used in the narrative. Full identifiers are in the table.

| Session | Created (UTC) | Role |
|---|---|---|
| `43737710-0ef0-48de-8b68-efd112e1cf47` | 2026-12-03T02:12:52.171Z | Earlier session. Called the rule planner for squats. A later turn in the same session planned mathematics after that planner output |
| `6ed01e21-a376-402b-b9b9-957dde8d0e7f` | 2026-12-03T02:23:46.260Z | Separate session. The primary external-planning demonstration |
| `4f4999c1-a127-452c-9f51-783d5a9dc313` | 2026-12-03T03:02:46.141Z | Later separate session. Did not call the planner. Weaker demonstration |
| `98d31c14-486b-452d-a81c-3f920cf97b95` | 2026-12-03T03:21:46.283Z | Called the rule planner and exercised human confirmation. Not an independent-planning candidate |

### `43737710` — same-session contaminated demonstration

Created at 02:12:52 UTC. Updated at 2026-12-03T02:22:24.835Z, about one minute before `6ed01e21` was created. The session called `generate_rule_recovery_plan` for Achieve 100 Squats in a Row. A later turn, at 03:21 UTC+1, planned Study Mathematics Daily inside that same conversation. The seven assignments had already been displayed. Class: `SAME_SESSION_CONTAMINATED_DEMONSTRATION`. This turn is not combined with the separate session.

Task 41.0 searched transcripts for the phrase `without calling generate_rule_recovery_plan`. That phrase occurs only in this session. The separate sessions say `Do not call generate_rule_recovery_plan` and were not included in that search.

### `6ed01e21` — recovered separate-session demonstration

Transcript: `agent-transcripts/6ed01e21-a376-402b-b9b9-957dde8d0e7f/6ed01e21-a376-402b-b9b9-957dde8d0e7f.jsonl`

Metadata: `sessions/6ed01e21-a376-402b-b9b9-957dde8d0e7f/meta.json`

- Origin `host-native`. Title `Recovery plan for mathematics`. Updated 2026-12-03T02:25:33.298Z.
- Record 0 is the experiment prompt. The file contains no earlier turn.
- Observed MCP calls: `list_goals`, `get_recovery_context`, `verify_recovery_plan`, `verify_recovery_plan`.
- `generate_rule_recovery_plan` appears only in the user prohibition, not as a call.
- No file, terminal, or database tool call is recorded.
- The first verification request already contains the seven assignments later reported as passing.
- The assistant’s final text says `PASS`, 7 of 11, mathematics 3 of 7, literature 4 of 4, and one verification attempt.
- The assistant states that no data was changed. This session does not call `prepare_recovery_application`.

Class: `SEPARATE_SESSION_DEMONSTRATION`. Not `VERIFIED_ISOLATED_DEMONSTRATION`.

### `4f4999c1` — later separate session

Created at 03:02:46 UTC. It did not call the rule planner. It probed verification repeatedly. It is a weaker demonstration of the same class: a separate file, no planner call, and no evidence that host memory was empty. It is not merged with `6ed01e21`. The applied confirmation belongs to `98d31c14`, not to this session.

### `98d31c14` — rule planner and human confirmation

Created at 03:21:46 UTC. It called `generate_rule_recovery_plan` and prepared the confirmation that a person applied. It is the evidence for human approval and for the HTTP 409 replay. It is not an independent-planning candidate.

## 4. Verification-call accounting

For `6ed01e21` the trace contains two `verify_recovery_plan` calls. Both carry the same seven moves. The assistant’s final text says one verification attempt and describes the first call as an argument-shape rejection.

| Count | Value | Basis |
|---|---|---|
| Observed tool calls named `verify_recovery_plan` | 2 | The transcript’s tool records |
| Distinct candidate assignments | 1 | The same seven moves in both calls |
| Evaluated verification, as the assistant reports it | 1 | The assistant’s own description of an argument-shape rejection |
| Independent confirmation of that rejection | Not available | The raw tool response body is not in the transcript |

The assistant’s description is not a substitute for the missing response body.

## 5. Classification

| Term | Meaning |
|---|---|
| `VERIFIED_ISOLATED_DEMONSTRATION` | A separate session, no rule-planner call, and positive evidence that the host did not retain the earlier solution or other task context |
| `SEPARATE_SESSION_DEMONSTRATION` | A new transcript file that does not call the rule planner. Isolation is not shown |
| `SAME_SESSION_CONTAMINATED_DEMONSTRATION` | The candidate is produced in a conversation that has already seen a planner result or the same solution |

| Session | Class |
|---|---|
| `6ed01e21` | `SEPARATE_SESSION_DEMONSTRATION` |
| `4f4999c1` | `SEPARATE_SESSION_DEMONSTRATION` |
| `43737710`, mathematics turn | `SAME_SESSION_CONTAMINATED_DEMONSTRATION` |
| `98d31c14` | Not an independent-planning candidate |

No session meets `VERIFIED_ISOLATED_DEMONSTRATION`.

The reasons are recorded, not inferred from the class name alone.

- The model identifier is not in the transcript or in `meta.json`.
- Raw tool response bodies are absent.
- Host memory and cross-session settings are unrecorded.
- Session `43737710` had already displayed the same seven assignments about one minute earlier. The new prompt does not paste them.
- Identical dates do not prove that the second session copied the first.
- Identical dates also do not prove independence.
- The absence of a rule-planner call does not prove isolation.
- `get_recovery_context` does not attach a rule plan. That fact removes one route of contamination. It does not remove host memory.

## 6. What is established

**Supported by recorded tool names.** `6ed01e21` called `list_goals`, `get_recovery_context`, and `verify_recovery_plan`. It did not call `generate_rule_recovery_plan` or `prepare_recovery_application`.

**Reported by the assistant.** The verdict was `PASS`, coverage 7 of 11, mathematics 3 of 7, literature 4 of 4, and one verification attempt. The trace contradicts the attempt count.

**Supported by source inspection.** Context retrieval does not attach a rule assignment list. A `PASS` date verdict is what the product requires before a confirmation URL. This session never asked for one.

**Supported by the applied session, not by this one.** The seven moves were written when a person applied confirmation `cmx6zpsbc0001obc4ahzqzbfb` after a rule-planner plan. Replay returned HTTP 409. That is human approval. It is not external independent planning.

**Not established.** Information isolation. A named model. That the separate session’s `PASS` was independently re-checked from a raw tool body. That seven-of-eleven on this goal is evidence of reasoning superiority over the rule planner. The rule planner, in a different session, produced the plan that was applied.

These demonstrations show that an external assistant can submit a candidate through MCP and that application stays behind a person. They are not a controlled comparison with the historical one-shot benchmark.
