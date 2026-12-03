# SmartGoal — Agent Guide

> Audience: AI coding agents and new contributors. Read this before making changes.
> Reconstructed for the frozen tree on 3 December 2026. The 10 November reconstruction is no longer current. It is preserved as `docs/SMARTGOAL_CURRENT_STATE.md`.

Inspect `git status` before editing. `AGENTS.md` and `docs/` are ignored by `.gitignore`. Tracked research files under `backend/research-output/` are not. Do not treat an ignored file as absent, and do not force-add a whole ignored directory.

## Project overview

SmartGoal is an Android-first mobile app for personal goal management. Users create goals, break them into scheduled steps, track progress, optionally submit video proof for administrator review, and earn XP, ranking scores, and a Goal Streak. An OpenAI planner can suggest goals and steps. The Bachelor thesis is **Machine Learning–Based Mobile Application for Personalized Learning and Goal Management**. Adaptive recovery is future work in that thesis. The TDK research in this repository is separate and is frozen at the implementation checkpoint below.

## TDK research

**Title.** Progress-Aware and Constraint-Verified Goal Recovery Using Large Language Models and Model Context Protocol (MCP).

**Freeze.** Tag `tdk-implementation-final-v1`, commit `de511961e91046a1948fc24d95f1199a70535ad6`. Do not change planner behaviour, verifier behaviour, prompts, MCP tools, frozen datasets, manifests, or historical results unless the user explicitly opens a new implementation task.

**Read before any new research task, in this order.**

1. `backend/research-output/EXPERIMENT_HISTORY.md`
2. `backend/research-output/RESEARCH_DECISIONS.md`
3. `backend/research-output/TDK_RESEARCH_AUDIT.md`
4. `docs/TDK_RESEARCH_NAVIGATION_GUIDE.md`

`docs/TDK_RESEARCH_CONTEXT.md` is the earlier proposal for progress-aware recommendation and user-outcome studies. It is not the current protocol. `docs/SMARTGOAL_CURRENT_STATE.md` is the 10 November implementation snapshot. Neither file is an authority for the current source.

**Two contracts.** Historical Phases 3A–3F and Task 37 require full recovery of a declared set. The product may return a verified subset after full recovery is impossible: 14-day lookback, 366-day horizon, at most 100 selected misses, workload scope `recovery_dates`, then at most 16 probes and 2048 nodes. Do not mix the denominators. A verified subset is not, in general, a proof of the optimal subset. `UNKNOWN` is not a pass. `SEARCH_FAILED` is not an infeasibility proof.

**Do not modify** frozen JSON, JSONL, reports, or manifests under `backend/research-output/`. Several runners overwrite those filenames in place. Reproduction commands in the README write to `backend/tmp/` when an `--out` directory is given. Do not run a live model call unless the user asks for one.

**Do not expose** `.env` values, `DATABASE_URL`, JWT secrets, `OPENAI_API_KEY`, AWS keys, MCP bearer tokens, or real user data. `RECOVERY_ANDROID_ACCEPTANCE.md` contains fixture credentials. Do not copy them into the thesis or into chat.

**Completed and not completed.** Phases 3A–3F, Tasks 34–40, and the Task 41.0–41.1B documentation are completed research. Task 41.2 (related work), Phase 3G, repeated trials, and statistical validation are not started. Phase 3G needs scenarios that were not used to tune the planner or the prompts. Do not describe a planned study as a result.

## Tech stack

| Layer | Tech |
|---|---|
| Mobile | React Native and Expo, TypeScript, React Navigation |
| Backend | Node.js, Express 4, TypeScript (ESM, `tsx`), Prisma, PostgreSQL |
| Auth | JWT access token and rotating refresh token, bcrypt password hashing |
| Storage | AWS S3 for proof videos (presigned PUT/GET) |
| AI | OpenAI Chat Completions for goal suggestion, proof review, and the anti-farm check. Research recovery uses `RECOVERY_OPENAI_API_KEY` when set |
| Research | Rule planner, verifier, LLM loop, hybrid selector, fixture MCP, product MCP |
| Infra | `backend/docker-compose.yml` for Postgres. Secrets stay in local `.env` |

## Where code lives

`backend/src/routes/auth.ts` is still large. It is not the only backend module. Do not put new recovery, MCP, or research code into it merely because an old guide said every endpoint lived there.

| Area | Location |
|---|---|
| HTTP entry | `backend/src/serverFactory.ts` mounts `/mcp`, `/recovery-confirmations`, `/health`, and `/auth` |
| Account, goals, proof, dashboard | `backend/src/routes/auth.ts` |
| Recovery API | `backend/src/routes/recovery.ts`, mounted from `auth.ts` at `/auth/goals/:goalId/recovery` |
| Product MCP | `backend/src/mcp/` (`sgmcp_` tokens; scopes `goals:read`, `recovery:compute`, optional `recovery:write`) |
| Progress, recurrence, verification | `backend/src/goals/` |
| Frozen research methods | `backend/src/research/` |
| Research fixture MCP | `backend/src/research/mcp/` (`smartgoal-research`, cases `C01`–`C42`, no database) |
| Schema | `backend/prisma/schema.prisma` and `backend/prisma/migrations/` (35 checked-in migrations) |
| Backend tests | `backend/test/` |
| Frontend | `frontend/src/`. API wrappers are in `frontend/src/api/auth.ts`. Frontend tests are under `frontend/test/` |

November 2026 line numbers in `docs/SMARTGOAL_CURRENT_STATE.md` are not the line numbers of this tree. Search for the symbol.

## Commands

```bash
# Backend (from backend/)
npm run dev
npm run build
npm test
npm run test:mcp
npm run prisma:generate
npm run prisma:migrate

# Frontend (from frontend/)
npm start
npm run android
npx tsc --noEmit
```

HTTP integration tests need an isolated database. The commands and the disposable database name are in `README.md`. Do not point them at a database that holds real user data.

## Behaviour that later edits must preserve

- `POST /auth/refresh` checks the stored refresh-token digest, rotates the refresh token, and returns a new access token. The frontend shares one refresh across concurrent calls (`frontend/src/auth/refreshGate.ts`).
- `GET /auth/dashboard` is consumed by Home, Today, Progress, and the reminder scheduler. Keep its response usable by those screens.
- Step completion remains one row per step per civil date.
- Progress counts completed occurrences against expected occurrences. A recovery move removes the missed date from the expected set when that date is in the window and adds the recovery date when that date is in the window (`dashboardProgressPercent` in `backend/src/goals/recurrenceSchedule.ts`). Completing a step, including a recovered occurrence, changes progress. XP, ranking scores, and Goal Streak are not awarded for that step completion. Explicit goal completion can change Goal Streak and, for an eligible AI goal, XP. Ranking scores are credited when an administrator approves the video, and that approval can award zero under the anti-farm and duplicate-award checks.
- Proof attempts still follow `PENDING_UPLOAD → PENDING_REVIEW → APPROVED|REJECTED`. Approval can complete the goal. Do not weaken the duplicate-award guards.
- Whether a goal is treated as an AI goal is still split between server fields and the client marker in `frontend/src/motivation/appGoals.ts`. Check both before changing that rule.
- Recurring events still use `seriesId`, with `scope=series|single`.
- The AI suggestion JSON consumed by the planner modal remains a client contract.
- The 10 November note about an uncommitted `GoalDetailScreen.tsx` edit is obsolete. The current screen already falls back to the server `failedAt` / `failedReason`. Do not revert current source to match the November snapshot.

Historical bugs named in the 10 November snapshot, including a mock proof-review route and proof not being enforced on every completion path, were not re-audited for this guide. Do not treat them as open, and do not treat them as fixed, without reading the current handler.

## Secrets

Never print or commit `.env`, `DATABASE_URL`, JWT secrets, API keys, AWS keys, MCP tokens, or user records.
