> **Historical snapshot, 10 November 2026.** The implementation has changed since this reconstruction. Reported bugs, line numbers, the single-router description, the migration count, and the list of missing features are not verified descriptions of the current tree. Do not repair the application from this file. Read `README.md`, `AGENTS.md`, `docs/TDK_RESEARCH_NAVIGATION_GUIDE.md`, and the current source. This notice does not say that every issue below has been fixed.

# SmartGoal — Current Implementation State

> Reconstructed 2026-11-10 directly from code. Every claim is labeled:
> **VERIFIED IN CODE** (with file/function refs), **PREVIOUSLY DECIDED** (from prior design discussions, pending verification), or **NOT VERIFIED**.
> No application code was modified to produce this document.

---

## 1. System overview

- Backend: single Express router `authRouter` mounted at `/auth` (`backend/src/serverFactory.ts:25`). All endpoints live in `backend/src/routes/auth.ts` (~3192 lines). `GET /health` exists.
- Database: PostgreSQL via Prisma (`backend/prisma/schema.prisma`). 19 migrations applied through `20260422181231`.
- Frontend: Expo RN app; all API calls in `frontend/src/api/auth.ts`; screens fetch on focus, no caching layer.
- AI: OpenAI Chat Completions used for (a) goal suggestion `POST /auth/ai/goal`, (b) video proof review, (c) anti-farm reward check. All three degrade differently when `OPENAI_API_KEY` is absent.

---

## 2. Authentication & sessions

**VERIFIED IN CODE**

- `POST /auth/register`, `POST /auth/login` — bcrypt(10) password hashing; returns `{user, accessToken, refreshToken}` (`auth.ts:647–717`).
- Access token: JWT `{sub, type:'access', role}`, TTL `ACCESS_TOKEN_TTL` default `15m` (`signAccessToken`, `auth.ts:599`). Refresh token: JWT `{sub,type:'refresh'}`, TTL default `30d` (`signRefreshToken`, `auth.ts:605`). Refresh token is bcrypt-hashed into `User.refreshTokenHash`.
- `POST /auth/logout` verifies refresh JWT and nulls `refreshTokenHash` (`auth.ts:1235`).
- Frontend stores tokens + user JSON in `expo-secure-store` (`AuthContext.tsx:25–27`).

**Gaps / issues**

- **No token-refresh endpoint exists.** The refresh token is only used for logout. After ~15 min the access token expires and every API call returns 401; the frontend has no refresh call (`api/auth.ts` has no refresh function). Users must log in again. **VERIFIED IN CODE — likely the most user-visible bug.**
- `refreshTokenHash` is written on every login/register but never verified anywhere — it does not actually gate anything. **VERIFIED IN CODE.**
- No rate limiting, no password reset, no email verification. **VERIFIED IN CODE.**

---

## 3. Goal → Step → Progress (core domain)

**VERIFIED IN CODE**

- `Goal` model: `title, description, requirement, requirementSource(USER|AI), rankField(Sport|Academy|Entertainment|null), progressPct, dueAt, completed, difficultyScore/Confidence/Reason, pointsAwarded, xpAwarded, deletedAt, failedAt, failedReason(EXPIRED|GAVE_UP)` (`schema.prisma:80–109`). Soft-delete via `deletedAt`; failure via `failedAt`+`failedReason`.
- `GoalStep`: `text, order, dueAt, repeat, repeatDay, repeatMonth` (`schema.prisma:133–154`). Repeat values handled: `daily|weekly|monthly|yearly` (+`once`/null) in `isStepScheduledToday`, `countRepeatOccurrencesBetween`, `addRepeatInterval` (`auth.ts:299–448`).
- `GoalStepCompletion`: unique `(stepId, date)` — at most one completion per step per day (`schema.prisma:156–167`). Toggle endpoint `POST /auth/goals/:goalId/steps/:stepId/completion` upserts/deletes (`auth.ts:2213–2251`).
- Progress computation: `GET /auth/dashboard` computes `todayPct` (today's scheduled steps done) and overall `progressPct` = Σ per-step (completions / expected occurrences until `dueAt`, capped at 100 expected when no deadline) × equal weight (`auth.ts:1614–1683`). `Goal.progressPct` column exists but is only a stored field; dashboard computes live values.
- Frontend: `GoalDetailScreen` edits goal + steps (create/update/delete steps, schedule shorthand parser `parseScheduleShortText`); `TodayDetailsScreen` toggles today's steps; `ScheduleWeekScreen`/`CalendarScreen` manage events; `GoalsScreen` lists goals with complete/quit/delete; `GoalsDetailsScreen` shows aggregate stats.
- Goal creation paths: manual (`GoalDetailScreen` → `createGoal`, no `rankField` sent), AI planner (`AiPlannerModal` → `aiSuggestGoal` → `createGoal` with `rankField`, `pointsAwarded`, `xpAwarded`, `requirement`), AI recommendation accept (`AiGoalRecommendationScreen` → same + difficulty fields + `createGoalStep` per step).

**Partially implemented / issues**

- `Goal.progressPct` stored column is essentially unused for display (dashboard recomputes). **VERIFIED IN CODE.**
- Step `done` boolean on `GoalStep` exists in schema but is unused — completions live only in `GoalStepCompletion`. **VERIFIED IN CODE.**
- `PUT /auth/goals/:id` accepts `progressPct` and `completed` directly — clients can set arbitrary progress or complete any goal (see §5). **VERIFIED IN CODE.**
- Expired goals are failed lazily: `GoalsScreen.refresh` calls `failGoal(EXPIRED)` for past-due incomplete goals on list load (`GoalsScreen.tsx:86–104`), not by a server job. **VERIFIED IN CODE.**

---

## 4. Proof verification & approval workflow

**VERIFIED IN CODE**

- Model `SmartGoalProofAttempt`: `status PENDING_UPLOAD→PENDING_REVIEW→APPROVED|REJECTED`, `requirementText, proofKey, proofUrl, aiFeedback, awardedPoints, awardedXp` (`schema.prisma:111–131`).
- Upload flow: `POST /auth/goals/:id/proof-attempts/presign` creates attempt + S3 presigned PUT (`auth.ts:1815`); client PUTs video directly to S3 (`SmartGoalProofScreen.tsx:166`); `POST .../submit` sets `PENDING_REVIEW` and, if `auto_ai_review_enabled` AppSetting is on, runs AI review asynchronously (`auth.ts:1862–1928`).
- AI review: downloads video from S3 → ffmpeg extracts ≤60 frames @6fps → `runOpenAiProofReview` sends frames+requirement to OpenAI vision, returns APPROVE/REJECT JSON (`auth.ts:1035–1233`, `1162–1233`). Approval calls `completeGoalForUser`.
- Admin flow: `GET /auth/admin/proof-attempts?status=`, `POST .../presign-view`, `POST .../decision` (APPROVE/REJECT + feedback → notification + completion on approve), `POST .../ai-review` (manual AI run), `GET/POST /auth/admin/settings/auto-ai-review` (`auth.ts:719–1033`). Admin = `UserRole.ADMIN`, checked via JWT role claim + DB fallback (`requireAdminFromReq`, `auth.ts:630`).
- Notifications: `createProofDecisionNotification` writes `UserNotification` rows (`auth.ts:281`); user polls `GET /auth/me/notifications` from `HomeScreen.loadInbox`.
- Frontend: `SmartGoalProofScreen` (pick video → presign → upload → submit → poll every 2s), `AdminProofReviewScreen` (admin list, view via presign, AI review button, auto-AI toggle, approve/reject), `ProgressScreen` lists user's attempts grouped by goal.

**Issues / gaps**

- **`POST /auth/goals/:id/proof-attempts/:attemptId/mock-review` lets ANY authenticated goal owner approve/reject their own attempt** — it only checks ownership + `PENDING_REVIEW`, then calls `completeGoalForUser` on APPROVE (`auth.ts:2065–2108`). This bypasses admin review entirely. Intended as a dev/mock endpoint but is live. **VERIFIED IN CODE — security/design issue.**
- **Proof is not enforced server-side.** `PUT /auth/goals/:id {completed:true}` completes ANY goal — including SmartGoals — without proof, and still computes rewards (`auth.ts:2508–2576`). The UI routes SmartGoals to the proof screen, but the API does not require it. **VERIFIED IN CODE — contradicts "proof-gated completion" if that was intended.**
- Proof requirement applies only to client-marked "app goals" (`appGoals` AsyncStorage). Backend has no flag distinguishing proof-required goals; `requirementSource='AI'` is the closest signal but is not enforced. **VERIFIED IN CODE.**
- AI review requires S3 + OpenAI + ffmpeg; failures leave attempt in `PENDING_REVIEW` with `aiFeedback` error text; admin can still decide manually. Reasonable degradation. **VERIFIED IN CODE.**
- Only video proofs supported (client picks `MediaTypeOptions.Videos`); README mentions images/docs but code is video-only. **VERIFIED IN CODE.**

---

## 5. Points, XP, streaks, anti-farm

**VERIFIED IN CODE**

- Rewards computed in `computeSmartGoalRewardsForCompletion` (`auth.ts:113–208`): only when goal "looks smart" (`requirementSource='AI'` OR `difficultyScore!=null` OR `pointsAwarded`/`xpAwarded` is a number — note these columns are non-null ints so **every persisted goal satisfies this**) AND `rankField != null`. Base = `pointsAwarded` (default 1) and `xpAwarded` (default 50→ actually `xpAwarded` column default 50, but POST /goals writes `isSmart?50:0`).
- Anti-farm: fetches user's 20 most recent completed `requirementSource='AI'` goals in same field; if `OPENAI_API_KEY` set → LLM judge (`runOpenAiSmartGoalFarmCheck`, `auth.ts:210`) decides farm=true → 0 rewards; else Jaccard title-similarity ≥0.55 + difficulty ≤ previous → 0 rewards (`auth.ts:176–207`).
- Award paths: `completeGoalForUser` (proof approvals, AI review, admin decision, mock-review) and `PUT /auth/goals/:id` when `completed` flips false→true (`auth.ts:2524–2576`). Both increment `User.xp` and the field score (`sportScore|academyScore|entertainmentScore` via `scoreFieldForRankField`), then `refreshLeaderboardTop`, then `updateGoalStreakForUser`.
- Streak: `goalStreakDays`/`lastGoalCompletedAt` on User; consecutive-day logic in `updateGoalStreakForUser` (`auth.ts:475–502`), called on every completion regardless of goal type.
- Level: `floor(xp/100)+1` (`computeLevelFromXp`, `auth.ts:456`).
- `POST /auth/recompute-scores` rebuilds field scores as **count of completed goals per field** (`+1` each) — NOT the sum of `pointsAwarded` (`auth.ts:2697–2741`). Inconsistent with incremental awarding. **VERIFIED IN CODE — bug/discrepancy.**
- `POST /auth/me/score-history/append` + `GET /auth/me/score-history` store up to ~120 score snapshots on `ScoreHistoryPoint`; client also caches in `score_history_v2` AsyncStorage. Score = sum of 3 field scores (`GET /auth/dashboard`).

**Duplicate-reward protection**

- `completeGoalForUser` early-returns `{awardedPoints:0}` if `goal.completed` already true (`auth.ts:79`). PUT path only rewards when `existing.completed === false`. **VERIFIED IN CODE — reasonable but not transactional** (concurrent requests could double-award; no DB transaction around reward+update).
- `SmartGoalProofAttempt.awardedPoints/awardedXp` record what was granted per attempt.

**Issues**

- `PUT /auth/goals/:id` response does NOT include `rewardsApplied`, but `GoalDetailScreen.tsx:421` and the type in `api/auth.ts:576` expect it → toast always shows `+0 XP. +0 points.` for direct completions. **VERIFIED IN CODE — dead field/bug.**
- Custom (non-smart) goals with a `rankField` still pass `looksLikeSmartGoal` (because `pointsAwarded=0`/`xpAwarded=0` are numbers) → award `max(1,0)=1` field point, 0 XP, and update streak. Edge case, probably unintended. **VERIFIED IN CODE.**
- Quit penalty: `GoalsScreen` shows `SMARTGOAL_QUIT_XP_LOSS = 50` in the confirm dialog (`GoalsScreen.tsx:60`) but `failGoal` never deducts XP — display-only penalty. **VERIFIED IN CODE.**
- `motivation/progress.ts` (`LocalProgress`, `applyStepToggle`, `applyGoalCompletedBonus`) is **dead code** — nothing imports it; local XP/level/streak duplicated server-side. **VERIFIED IN CODE.**

---

## 6. Ranking & categories

**VERIFIED IN CODE**

- Fields: `Sport | Academy | Entertainment` (`RankField` enum). Per-user scores `sportScore/academyScore/entertainmentScore`; total `score` = sum (dashboard).
- `GET /auth/leaderboard` refreshes `LeaderboardTop` for all 3 fields then returns top-10 + me per field (`auth.ts:2630`). `GET /auth/leaderboard/field?field=&limit=&offset=` paginated (`auth.ts:2743`).
- `refreshLeaderboardTop` recomputes #1 from `User` table on every leaderboard read — the `LeaderboardTop` table is only a cache of the current top user name/points.
- Frontend `RankingScreen`: field tabs filtered by `settings.interestedFields` (Profile settings, SecureStore); `rankingMode` toggle in Profile hides the Ranking tab entirely (`BottomTabs.tsx:64`). "Move" button jumps to user's rank page.
- `inferRankFieldFromDescription` parses `field:sport|academy|entertainment` markers from goal descriptions on PUT (`auth.ts:504`, used at `2515`) — legacy heuristic.

**Discrepancies vs decisions**

- **Entertainment currently participates in competitive ranking** (own leaderboard field, scores, tab). If the decision "Entertainment should not participate" stands, this is unimplemented. **PREVIOUSLY DECIDED vs VERIFIED IN CODE — discrepancy.**
- **No explicit ranking-eligibility flag on Goal.** Any completed goal with `rankField` awards points → ranking. "Ranking eligibility separated from normal completion" is not modeled. **PREVIOUSLY DECIDED — not implemented.**

---

## 7. AI features

**VERIFIED IN CODE**

- `POST /auth/ai/goal` (`auth.ts:1262–1490`): prompt + optional deadline + intensity → OpenAI returns strict JSON `{ok, suggestion:{title, description, field, deadline, requirement, difficultyScore, difficultyConfidence, difficultyReason, steps[{text,schedule}]}}` validated by inline zod `OutSchema`. Server computes `pointsAwarded = round(difficultyScore^1.2)`, `xpAwarded = pointsAwarded`, then pre-runs the farm check against the user's completed same-field goals and may zero the displayed rewards.
- Requirement generation is AI-owned for SmartGoals; user attempts to inject requirements are stripped by `sanitizePromptForRequirement` and the prompt forbids user-supplied requirements; `PUT /auth/goals/:id` rejects `requirement` edits when `requirementSource='AI'` (`auth.ts:2499`).
- Frontend entry points: `AiPlannerModal` (Goals screen → describe plan → AI suggest → editable → save as SmartGoal + steps, `markAppGoal`), `HomeScreen.createAiRecoFromBehavior` (builds a behavior summary from goals/steps/today progress + "avoid recent recos" list → `aiSuggestGoal` → stores reco in AsyncStorage + fires local notification), `AiGoalRecommendationScreen` (edit/accept/reject stored reco; accept creates goal + steps).
- Recommendations are **local-only** (AsyncStorage `ai_goal_recos_v1`, max 50) — not in Postgres. **VERIFIED IN CODE.**

**Gaps relevant to TDK**

- Recommendation is one-shot per user request; no progress-aware adaptation, no recovery suggestions after failure/expired goals, no scheduling of recommendations. `failedGoals`/`appGoals`/`progress` data exists client-side but is not fed back into prompts except the coarse HomeScreen summary. **VERIFIED IN CODE.**

---

## 8. Events & calendar

**VERIFIED IN CODE**

- `Event` model + `seriesId/seriesStartAt/seriesEndAt` for recurring series (`schema.prisma:192–210`).
- `POST /auth/events`: non-repeating → dedupe-by-fields create; repeating → expands occurrences (≤500 guard) into rows sharing `seriesId` (`auth.ts:2846–2977`). `PUT /auth/events/:id?scope=series|single` shifts whole series or one event (`auth.ts:2979–3121`); `ensureSeriesForLegacyRepeatingEvent` backfills series for old rows (`auth.ts:531`). `DELETE /auth/events` bulk with `confirm=YES_DELETE_MY_EVENTS`; `DELETE /auth/events/:id?scope=` deletes series or single.
- `GET /auth/events?from&to` includes series-overlap rows for month views (`auth.ts:2253`).
- Frontend `CalendarScreen` (month view, occurrence expansion client-side), `ScheduleWeekScreen` (week modify), `EventDetailScreen`, `TodayDetailsScreen` (today's events/steps/goals).

---

## 9. Notifications

**VERIFIED IN CODE**

- Local scheduled reminders via `expo-notifications`: `scheduler.ts` schedules event (default 30min before, up to 25 events), goal-due (1 day), step-due (3h) reminders from dashboard data; settings in `NotificationSettingsScreen` (per-type offsets). Re-scheduled on app-active via `autoScheduleRemindersForSignedInUser` (60s throttle) in `App.tsx`.
- Server-side `UserNotification` inbox: only proof decision notifications today; polled by `HomeScreen.loadInbox` (`sinceMs` incremental sync) into local `notif_inbox_v1_<userId>`.
- Push-token infra (`UserPushToken`, `UserReminderSetting`, `ReminderDelivery` tables) was added in migration `20260419013249` then **dropped** in `20260420160926` — server push was abandoned; reminders are local-only. **VERIFIED IN CODE.**
- `add_push_reminders` migration history explains `notifications/` naming; no Expo push tokens are registered anywhere. **VERIFIED IN CODE.**

---

## 10. Frontend screens inventory

| Screen | Role | Key calls |
|---|---|---|
| `HomeScreen` | Dashboard: score/xp/level/streak, nextGoal w/ progress bars, today events/goals/steps, notification inbox modal, "AI recommend" behavior-based reco | `getDashboard`, `listGoals`, `listGoalSteps`, `aiSuggestGoal`, `toggleGoalStepCompletion` (via TodayDetails), inbox sync |
| `TodayDetailsScreen` | Today's steps/events/goals detail + step toggle | `getDashboard`, `toggleGoalStepCompletion`, `deleteEvent` |
| `GoalsScreen` | Goal list (active/failed/completed sections), complete/quit/delete w/ confirms, expiry sweep, SmartGoal inference | `listGoals`, `updateGoal`, `failGoal`, `deleteGoal`, `getDashboard` |
| `GoalDetailScreen` | Goal+steps editor; SmartGoal read-mostly; finish → proof (app goals) or complete (custom) | `getGoal`, `listGoalSteps`, `createGoal(Step)`, `updateGoal(Step)`, `deleteGoalStep` |
| `GoalsDetailsScreen` | Aggregate goal stats | `listGoals` |
| `SmartGoalProofScreen` | Video proof upload + status polling | presign/submit/get/presign-view proof APIs |
| `AiGoalRecommendationScreen` | Review/edit/accept/reject stored AI reco | local reco store + `createGoal`, `createGoalStep` |
| `AiPlannerModal` (component) | SmartGoal planner modal on Goals screen | `aiSuggestGoal`, `createGoal`, `createGoalStep`, `markAppGoal` |
| `CalendarScreen` / `ScheduleWeekScreen` / `EventDetailScreen` | Events & schedule | `listEvents`, `createEvent`, `updateEvent`, `deleteEvent` |
| `RankingScreen` | Per-field leaderboard, pagination, jump-to-me | `getLeaderboardField` |
| `ProgressScreen` | Score/xp/level/streak, score-history chart, proof history grouped by goal | `getDashboard`, `getMyScoreHistory`, `appendMyScoreHistoryPoint`, `listMySmartGoalProofAttempts` |
| `ProfileScreen` | Name/password edit, rankingMode toggle, interested fields, hobbies, bg color, notification settings link, admin entry | `updateMeName`, `changeMyPassword`, settings context |
| `AdminProofReviewScreen` | Admin proof queue + auto-AI toggle | admin proof APIs |
| `NotificationListScreen` / `NotificationSettingsScreen` | Inbox view / reminder settings | inbox, `expo-notifications` |
| `LoginScreen` / `RegisterScreen` | Auth | `login`, `register` |

---

## 11. Decisions register (from prior discussions)

| # | Decision (PREVIOUSLY DECIDED) | Status in code |
|---|---|---|
| D1 | Personal goals remain flexible and user-defined | VERIFIED IN CODE — custom goals have free-form title/desc/steps/requirement, no rankField by default |
| D2 | Sport and Academy can participate in competitive ranking | VERIFIED IN CODE — both have leaderboard fields and score columns |
| D3 | Entertainment should NOT participate in competitive ranking | **DISCREPANCY** — Entertainment has its own leaderboard field, score column, and UI tab |
| D4 | Proof verification depends on activity type/eligibility, not mandatory for every goal | PARTIAL — UI enforces proof only for client-marked app goals; backend does not enforce proof at all (`PUT completed` bypasses); no per-type eligibility model exists |
| D5 | Awarding points should avoid duplicate rewards | VERIFIED IN CODE (completed-flag guards; not transactional) |
| D6 | Ranking eligibility explicitly separated from normal goal completion | **NOT IMPLEMENTED** — completion with `rankField` directly awards ranking points; no separate eligibility flag |
| D7 | Preserve existing Goal → Step → Progress behavior | N/A — baseline behavior documented above |
| D8 | TDK research focuses on progress-aware adaptive recommendation/recovery, not the whole ranking system | N/A — see `docs/TDK_RESEARCH_CONTEXT.md` |

---

## 12. Known technical debt & open questions

**Technical debt (VERIFIED IN CODE unless noted)**

1. `backend/src/routes/auth.ts` is a ~3200-line monolith containing all domains; `prismaAny: any` bypasses Prisma typing throughout.
2. No JWT refresh endpoint; access tokens die after 15 min.
3. `mock-review` endpoint allows self-approval of proofs (security hole if exposed beyond dev).
4. `PUT /auth/goals/:id {completed:true}` bypasses proof verification for SmartGoals.
5. `recompute-scores` counts completed goals (+1) instead of summing `pointsAwarded` — inconsistent with award path.
6. `rewardsApplied` expected by frontend but never returned by `PUT /auth/goals/:id`.
7. Reward/streak/score updates are not wrapped in transactions.
8. `Goal.progressPct` and `GoalStep.done` columns are dead; progress computed on the fly.
9. `motivation/progress.ts` is dead code (local XP system superseded by server).
10. Dual score-history stores (server `ScoreHistoryPoint` + AsyncStorage `score_history_v2`).
11. AI recommendations live only on-device — lost on reinstall/logout device change.
12. `inferRankFieldFromDescription` parses `field:` markers from free-text descriptions — fragile legacy heuristic.
13. Recurring events materialize ≤500 rows per series; long-running daily series will hit the guard.
14. Push notifications abandoned mid-feature (tables created then dropped); local notifications only — no reminders when app is killed (platform limits).
15. No tests, no lint/CI; `tsc` is the only static check.
16. Uncommitted WIP in `frontend/src/screens/GoalDetailScreen.tsx` (server-side failedReason fallback + hide step editing for failed goals).

**Open design questions (NOT VERIFIED — need user/thesis advisor input)**

- Should Entertainment goals be excluded from leaderboards (D3) and how — hide field, zero scores, or separate "non-competitive" completion rewards?
- What is the intended ranking-eligibility model (D6): per-goal opt-in, per-field rules, proof-gated eligibility, or difficulty threshold?
- Should proof be mandatory for SmartGoals server-side (D4), and which goal/activity types require which proof modality (video vs certificate vs self-report)?
- Is the anti-farm LLM check the intended long-term mechanism, or should rewards be rule-based for reproducibility (thesis evaluation)?
- Should AI recommendations move server-side for cross-device consistency and experiment logging (needed for TDK evaluation)?
