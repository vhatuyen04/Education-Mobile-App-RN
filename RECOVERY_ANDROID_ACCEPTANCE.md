# TDK recovery Android acceptance

Sign in as **tdk-recovery-qa@example.test** with password **TDK-Recovery-4015!**. These credentials are for the isolated fixture environment.

## Start the isolated environment

Run the following in PowerShell from the repository root with Docker Desktop running. If the dedicated acceptance PostgreSQL instance already listens on port 55415, start at `Set-Location backend`.

```powershell
docker run --name smartgoal-tdk-acceptance -d -e POSTGRES_USER=smartgoal_tdk_acceptance -e POSTGRES_PASSWORD=tdk_acceptance_local -e POSTGRES_DB=smartgoal_tdk_acceptance -p 127.0.0.1:55415:5432 -v smartgoal_tdk_acceptance_pg:/var/lib/postgresql/data postgres:16
docker exec smartgoal-tdk-acceptance pg_isready -U smartgoal_tdk_acceptance -d smartgoal_tdk_acceptance
```

Wait for `accepting connections`. On later sessions, start the existing Docker container with `docker start smartgoal-tdk-acceptance`.

```powershell
Set-Location backend
$env:SMARTGOAL_TDK_ACCEPTANCE = '1'
$env:DATABASE_URL = 'postgresql://smartgoal_tdk_acceptance:tdk_acceptance_local@127.0.0.1:55415/smartgoal_tdk_acceptance?schema=public'
npm.cmd exec -- prisma migrate deploy
npm.cmd exec -- prisma generate
node --import tsx test/recoveryAndroid.ts seed
node --import tsx test/recoveryAndroid.ts serve
```

Install dependencies with `npm.cmd ci` in the relevant directory if needed. The seed prints **D**, the server’s current civil date in Europe/Budapest, and the calendar dates and weekdays for D through D+8. The launcher binds to port 4015 on loopback. It substitutes controlled inference for T10 and returns an unevaluable model reply for other fixture requests. Login, context, planning, verification, apply and completion use the application routes and PostgreSQL. There is no mock HTTP endpoint.

Start an Android Emulator in Android Studio. In a separate PowerShell from the repository root:

```powershell
Set-Location frontend
$env:EXPO_PUBLIC_API_BASE_URL = 'http://10.0.2.2:4015'
npm.cmd run android -- --port 8085
```

Sign out of any existing app session and sign in to the fixture account. Open each numbered goal from **Goals**, tap **Recover missed steps**, confirm the checked steps and tap **Generate plans**. To apply, use **Select plan**, **Review application**, and **Apply verified plan**. Record any unexpected status, coverage or dates before applying.

### Reset or validate

Stop the acceptance backend with Ctrl+C. From the backend PowerShell with the acceptance environment variables set:

```powershell
node --import tsx test/recoveryAndroid.ts reset
node --import tsx test/recoveryAndroid.ts serve
```

Reset recreates the fixture account and its goals in a transaction. The launcher requires the explicit acceptance flag and dedicated database URL, and refuses a database that contains a non-fixture user. Reset when the server civil day changes or before repeating an Apply or completion case. Sign in again after reset.

For automated REST acceptance, stop the fixture backend and run `node --import tsx test/recoveryAndroid.ts validate` with the same environment variables. Validation resets the fixture account before and after the checks, so the goals are ready for a manual pass. The validator exercises the backend and database. Use the Android checklist to verify presentation and interaction.

## Manual cases

**Notation.** D is the civil date printed by the seed. Offsets such as −3 and +2 mean D−3 and D+2. **All** means **All dates available**. **Unlimited** means **No limit**. Targets refer to the recommended plan unless the row says otherwise. The validator checks the listed dates against the real REST routes. Date and workload bounds establish the expected partial coverage for these fixtures.

The product daily time limit applies to dates receiving a recovery assignment. Existing scheduled or completed work on those dates counts toward the limit. The limit leaves existing work on untouched dates in place. Apply tokens issued under this contract use version 3. Historical research runs and earlier token versions keep their global workload contract.

| Goal | Initial schedule and misses | Selection and exact settings | Expected result and recovery dates | Apply and inspect |
|---|---|---|---|---|
| **T01 — Full weekly recovery** | Weekly practice is scheduled on the weekdays of −3 and −1. Misses −10, −8, −3, −1. Its next native occurrence before the +5 deadline is +4. | Weekly practice. All. Unlimited. | **FULL RECOVERY 4/4**. Weekly practice **4/4**, at D, +1, +2, +3. | Apply four moves. Step Detail shows the four moved misses and the untouched +4 occurrence. Inspect Calendar and Today. |
| **T02 — Fully occupied daily recurrence** | Daily practice from −4 through +6. Four misses from −4 through −1. The native recurrence occupies every remaining date. | Daily practice. All. Unlimited. | **INFEASIBLE**, 0/4. The step needs four dates and has zero available. | Apply is unavailable. Check Recovery Results and Step Detail. The four misses remain. |
| **T03 — One-step partial recovery** | Practice exercises has six custom-date misses −6 through −1. Native dates +3, +4, +5 leave three free dates. | Practice exercises. All. Unlimited. | **PARTIAL RECOVERY 3/6**, all on the same step. Targets D, +1, +2. | Apply three moves. Check Step Detail for three remaining misses and Calendar for the targets. |
| **T04 — Mathematics and Literature** | Mathematics misses −6 through −1 and has native dates +3 through +6. Literature misses −8, −6, −4, −2 and has no future native dates. | Both steps. All. **90 min**. | **PARTIAL RECOVERY 7/10**. Mathematics **3/6** at D through +2. Literature **4/4** at D through +3. Shared dates stay within 90 minutes. | Apply seven moves. Inspect both Step Detail screens and Calendar. Three Mathematics misses remain. |
| **T05 — Daily plus weekly** | Daily practice has four misses −4 through −1 and occupies the remaining dates through +6. Weekly practice misses −10 and −3, with native date +4. | Generate with both steps first. Then uncheck Daily practice and regenerate. All. Unlimited. | Both selected yields **PARTIAL RECOVERY 2/6**, daily **0/4**, weekly **2/2**. Weekly alone yields **FULL RECOVERY 2/2**. Weekly targets D and +1 in either case. | Apply the weekly-only plan. Check Step Detail for both steps. No daily occurrence moves. |
| **T06 — Daily capacity with existing workload** | Recoverable practice takes 20 min and misses −2 and −1. Existing workload takes 35 min, misses −1, and remains scheduled on D and +1. Deadline +3. | All dates available and **20 min**. Generate with both steps checked, then with only Recoverable practice checked. Optional control: only Recoverable practice at **45 min**. | Both checked gives **PARTIAL RECOVERY 2/3**, with Recoverable practice **2/2** and Existing workload **0/1**. Practice alone gives **FULL RECOVERY 2/2** at either cap. All three plans place practice on +2 and +3. | Regenerate with both steps at 20 min; apply only after checking both results. Check Calendar for the two moves. In Step Detail, confirm the 35-min missed date −1 and the native dates D and +1 remain. |
| **T07 — Unavailable weekdays and dates** | Date-constrained practice misses −2 and −1. Deadline +3 with no future native occurrences. | Date-constrained practice. **Some dates unavailable**. Block the **weekday of D** and tap the **specific date D+1**. Unlimited. | **FULL RECOVERY 2/2** at +2 and +3. D is outlined as a weekday block and D+1 is filled as an individual block. | Apply. Check Calendar and Step Detail for +2 and +3. |
| **T08 — Unknown duration and workload** | Practice of unknown duration misses −2 and −1. Existing unknown workload occurs on D and +1. Deadline +1. | Practice of unknown duration. All. Generate with **45 min**, then choose **No limit** and regenerate. | With 45 min, **SEARCH FAILED** with unknown-duration guidance and no verified plan. With No limit, **FULL RECOVERY 2/2** at D and +1. | Apply the unlimited plan. Check Step Detail and Calendar. Only the two recovery dates move. |
| **T09 — Expandable recovery details** | Extended practice misses −5 through −1. Native dates +3 and +4 leave exactly three free dates. | Extended practice. All. Unlimited. | **PARTIAL RECOVERY 3/5**, targets D through +2. The step initially shows two assignments. **View all** reveals the third assignment and both remaining missed dates. **Show less** collapses them. | Apply after checking expansion and confirmation. Inspect Step Detail and Calendar. Two original misses remain. |
| **T10 — Multiple verified candidates** | Candidate comparison takes 37 min and misses −5, −3, −1. Deadline +8. | Candidate comparison. All. Unlimited. | **FULL RECOVERY 3/3** per plan. Plan 1 recommended at D through +2, Plan 2 at +3 through +5, and Plan 3 at +6 through +8. The launcher controls inference for the latter two. All three pass verification. | Select **Plan 2** and apply. Check only +3, +4, +5 appear as recovery targets in Calendar and Step Detail. |
| **T11 — Partial application preserves misses** | Practice set misses −3, −2, −1 and has a native occurrence +2. Preparation is done on −4. Progress starts at 20%. | Practice set. All. Unlimited. | **PARTIAL RECOVERY 2/3** at D and +1. | Apply. Confirmation shows two moved and one remaining. Progress stays 20%, −1 remains missed, and +2 stays native. Complete the D occurrence from Today and verify 40% without goal completion or rewards. Inspect Goal Detail and Step Detail. |
| **T12 — Write a research methods chapter** | Check the outline is done on −2. Write the methods draft missed −1. Deadline D. Progress starts at 50%. | Write the methods draft. All. **45 min**. | **FULL RECOVERY 1/1**, target D. | Apply. Progress stays 50%. Complete the recovered step in Today or Step Detail and verify 100% in Goal Detail. Then tap **Complete goal**. Verify +37 XP and one goal streak increment on a fresh fixture account. Skip optional ranking proof. Check the completion message and Home. |
| **T13 — Prior moves and duplicate prevention** | Previously moved practice misses −3 and −2, has a prior move −4 → +1, and has a native date +2. Deadline +2. | Previously moved practice. All. Unlimited. | **PARTIAL RECOVERY 1/2** at D. The prior move and native date occupy the other two dates. | Apply. Check Calendar and Step Detail for the new D target and preserved +1 target. Regenerate for the remaining miss and expect **INFEASIBLE**. The validator also checks that reusing the signed token returns 409. |
| **T14 — More than 100 misses** | Eight daily steps each have 14 misses. Weekly practice has two, for 114 total. Deadline +6. | Verify generation is blocked with all checked. Tap **Clear all**, then select **Weekly practice**. All. Unlimited. | **FULL RECOVERY 2/2** for the selected scope at D and +1. | Apply. Inspect Weekly practice in Step Detail. The 112 daily misses stay outside this plan. |
| **T15 — Ordinary goal without misses** | Preparation done on −1. Today’s activity is due D. Deadline +5. Progress starts at 50%. | No recovery selection or settings. | Goal Detail has no **Recover missed steps** entry. Today shows an ordinary activity. Coverage is inapplicable. | Complete Today’s activity normally and verify 100%. Check Today and Goal Detail for ordinary progress. |

## Quick checklist

- [ ] T01–T05 match full, partial and proven-infeasible counts and per-step coverage.
- [ ] T06–T08 respect workload, weekday blocks, individual dates and unknown durations.
- [ ] T09 expands and collapses per step. T10 recommends one of three verified plans and applies the selected alternative.
- [ ] T11–T13 preserve remaining misses, prior moves, completion and rewards.
- [ ] T14 accepts the weekly subset of a 114-miss goal. T15 follows the ordinary completion flow.
