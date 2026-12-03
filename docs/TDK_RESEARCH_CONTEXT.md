> **Historical proposal, not the current protocol.** This file is the earlier research direction: progress-aware adaptive recommendation and recovery, including user-outcome questions. Its research questions, proposed interventions, and user-outcome metrics were initial proposals. They are not the experimental protocol that was later run. The work narrowed to progress-aware, constraint-verified recovery of missed occurrences, using Rule, LLM, and Hybrid methods, with MCP interoperability. Longitudinal user-outcome evaluation, predictive modelling, personalised difficulty calibration, and broader adaptive recommendations have not been established by the current recovery experiments. Do not describe a proposal in this file as a completed result.
>
> Current documents: `backend/research-output/EXPERIMENT_HISTORY.md`, `backend/research-output/RESEARCH_DECISIONS.md`, `backend/research-output/TDK_RESEARCH_AUDIT.md`, and `docs/TDK_RESEARCH_NAVIGATION_GUIDE.md`. The implementation freeze is tag `tdk-implementation-final-v1`.

# TDK Research Context — SmartGoal

> Direction agreed in prior discussions (PREVIOUSLY DECIDED): the thesis research contribution is **progress-aware adaptive goal recommendation and recovery**, NOT the ranking/leaderboard system. This document maps that direction onto what exists in code today and what must be built/evaluated.

## 1. Research direction

**Core claim to investigate:** an AI-assisted goal coach that (a) recommends goals/steps conditioned on the user's observed progress behavior, and (b) detects stagnation/failure risk and adapts (recovery) — can improve goal completion outcomes versus a static planner.

The ranking system (points, XP, streaks, leaderboards) is gamification infrastructure — it supplies the *signal* (progress events) but is not the research object.

## 2. What exists today (VERIFIED IN CODE — reusable as research substrate)

| Asset | Location | Research use |
|---|---|---|
| Goal/Step/Completion data model | `backend/prisma/schema.prisma` (`Goal`, `GoalStep`, `GoalStepCompletion`, `Goal.failedAt/failedReason`) | Ground-truth progress trajectories per user |
| Progress computation | `GET /auth/dashboard` (`auth.ts:1564–1788`) — todayPct, overall progressPct vs expected occurrences | Progress-aware features (velocity, adherence) |
| Failure states | `Goal.failedAt`, `failedReason` (EXPIRED/GAVE_UP) + client `failedGoals` map | Recovery trigger labels |
| Behavior summary builder | `HomeScreen.createAiRecoFromBehavior` (`HomeScreen.tsx:144–241`) — serializes goals/steps/today-progress into a prompt | Baseline context encoder (rule-based, inspectable) |
| AI suggestion endpoint | `POST /auth/ai/goal` (`auth.ts:1262–1490`) — strict JSON contract, difficulty scoring, requirement generation | Recommendation generator to be adapted/evaluated |
| Recommendation store | `frontend/src/ai/recommendations.ts` (AsyncStorage) + accept/reject flow in `AiGoalRecommendationScreen` | Implicit feedback labels (accepted/rejected/pending) |
| Anti-farm reward check | `computeSmartGoalRewardsForCompletion` + `runOpenAiSmartGoalFarmCheck` (`auth.ts:113–267`) | Similarity/dedup machinery reusable for recommendation novelty |
| Notification inbox | `UserNotification` + `notifications/inbox.ts` | Intervention delivery channel |
| SmartGoal proof workflow | `SmartGoalProofAttempt` + AI video review | Optional verification signal for goal completion ground truth |

## 3. Candidate research questions

1. **RQ1 — Progress-aware recommendation:** Does conditioning goal suggestions on the user's step-completion history (adherence rate, preferred repeat cadences, typical deadline slack, past failure reasons) produce goals with higher completion rate than a context-free planner?
2. **RQ2 — Recovery intervention:** When a user accumulates missed scheduled steps or a goal approaches expiry with low progress, does an adaptive intervention (simplified steps, extended deadline, replacement goal, encouragement message) improve eventual completion vs no intervention?
3. **RQ3 — Cold-start vs learned personalization:** How much history is needed before progress-aware suggestions outperform the rule-based baseline? (Relevant for a mobile app with sparse data.)
4. **RQ4 — Explanation/acceptance:** Do users accept/reject AI recommendations differently when the suggestion cites their own progress data?
5. **RQ5 — Difficulty calibration:** Does the existing `difficultyScore` (1–100, LLM-estimated) correlate with actual completion? Can it be recalibrated per-user from history (feeds back into points/xp fairness)?

## 4. Proposed rule-based baseline (implementable without ML)

A transparent baseline the learned/LLM approach must beat — also useful as fallback when `OPENAI_API_KEY` is absent:

- **Adherence score** per user/field: completed scheduled step-occurrences ÷ expected occurrences over trailing 14–30 days (data already computable via `GoalStepCompletion` + repeat rules in `auth.ts:299–448`).
- **Cadence prior:** most frequent `repeat` type the user actually completes (daily/weekly/monthly).
- **Load capacity:** max concurrent active goals and steps/day the user sustains (from `dashboard.todaySteps` history).
- **Deadline slack:** median (dueAt − actual completion) for one-time steps.
- **Recovery rule:** if a goal's projected completion (current progressPct trajectory) < threshold by mid-deadline, trigger intervention: suggest reducing scope (fewer repeat steps), extend `dueAt`, or replace with an easier AI suggestion (`difficultyScore` lowered).

## 5. Evaluation metrics

- **Completion rate**: % of created goals reaching `completed=true` within `dueAt` (exclude deleted/failed).
- **Time-to-complete** and **deadline adherence** (completed before/after dueAt).
- **Step adherence**: fraction of scheduled step-occurrences completed per week.
- **Recovery success**: completion rate of goals that triggered a recovery intervention vs matched non-intervened goals.
- **Acceptance rate** of AI recommendations (reco status transitions in `ai/recommendations.ts` — needs server-side logging to be rigorous, see §7).
- **Calibration**: Brier/log-loss of predicted completion probability (if a predictive model is trained).
- **Engagement proxies**: streak days, score-history slope (`ScoreHistoryPoint`).

## 6. Required experimental data

- Per-user longitudinal step completions — **exists** in `GoalStepCompletion`.
- Goal lifecycle events (created/completed/failed/deleted, timestamps, field, difficultyScore, pointsAwarded) — **exists** in `Goal`.
- Recommendation impressions + accept/reject — **partial**: local-only AsyncStorage today; must be moved server-side for cross-device consistency and experiment logging.
- Intervention logs (what was suggested, when, outcome) — **missing**; needs a new table (e.g., `RecommendationEvent`/`Intervention`) — design pending user approval.
- Proof verification outcomes — exists (`SmartGoalProofAttempt`) but only for SmartGoals.

## 7. Implemented vs proposed

| Component | Status |
|---|---|
| Progress data collection (steps, completions, failures) | IMPLEMENTED |
| Rule-based behavior summary for prompts | IMPLEMENTED (`HomeScreen.createAiRecoFromBehavior`) — coarse, not evaluated |
| LLM goal suggestion endpoint | IMPLEMENTED (`POST /auth/ai/goal`) |
| Recommendation accept/reject UX | IMPLEMENTED (local storage) |
| Server-side recommendation logging | PROPOSED (needed for evaluation) |
| Progress-aware features (adherence, velocity, slack) | PROPOSED (computable from existing data; no code yet) |
| Recovery detection + intervention | PROPOSED (no code; `failedAt` is post-hoc only) |
| Predictive completion model | PROPOSED (optional; rule-based baseline first) |
| A/B or within-subject evaluation harness | PROPOSED |
| Ranking/leaderboard research | OUT OF SCOPE per decision (infrastructure only) |

## 8. Suggested next steps (pending user approval — do NOT implement yet)

1. Define the experiment: primary metric (recommendation acceptance? goal completion rate?), conditions (baseline planner vs progress-aware), population (app users vs pilot cohort).
2. Add minimal server-side logging for recommendations + outcomes (new Prisma models) — smallest change with highest research value.
3. Implement the rule-based baseline (§4) as a server module; expose it as an alternative suggestion mode for comparison.
4. Extend `POST /auth/ai/goal` (or a sibling endpoint) to accept a structured progress-features payload computed server-side from `GoalStepCompletion`.
5. Keep all changes additive and behind flags so existing Goal → Step → Progress behavior is untouched (per AGENTS.md rules).
