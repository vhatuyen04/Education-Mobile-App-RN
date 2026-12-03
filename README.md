# SmartGoal

SmartGoal is an Android-first app for setting personal goals, scheduling the work and tracking progress. It was developed for the Computer Science BSc thesis **Machine Learning–Based Mobile Application for Personalized Learning and Goal Management**. The repository also supports ongoing TDK research into adaptive recovery planning.

## Project scope

| Area | What is implemented |
| --- | --- |
| Bachelor Thesis | Account registration, sign-in and session refresh. Profile and preferences. Custom Goals, editable AI-assisted plans and behaviour-informed recommendations for new goals. Step scheduling, completion history, progress, Calendar, reminders and the notification inbox. Goal Streak, XP and levels. Optional field rankings, video evidence and administrator review. |
| Shared foundation | Mobile navigation and state, authenticated HTTP API, PostgreSQL and Prisma, civil-date and recurrence rules, goal and step lifecycle, completion records, progress calculation and regression tests. Recovery builds on the same step history and scheduling rules. |
| TDK research | Progress snapshots, missed-occurrence eligibility, availability and workload constraints, rule-based search with backtracking, direct and verified LLM variants, and hybrid planning. The repository includes frozen scenarios, date-level verification, comparative evaluation and replay, a fixture-only MCP service, and an authenticated recovery API. |

The approved Bachelor Thesis treats adaptive recovery as future work. The research implementation is retained here. In the Bachelor submission UI, the **Recover missed steps** action and its modal are temporarily hidden in Goal Detail by the `SHOW_RECOVERY_PLANNER` flag. The API, move ledger and handling of previously applied moves remain available. Research code also retains the mobile recovery modal for TDK.

## Architecture and repository layout

The React Native 0.88 / Expo SDK 58 client uses TypeScript, React Navigation, SecureStore and AsyncStorage. The TypeScript backend uses Node.js, Express 4, Zod, Prisma 6 and PostgreSQL 16. Docker Compose runs PostgreSQL. The backend runs as a separate Node.js process.

The mobile client sends JSON requests to the backend under `/auth`. PostgreSQL stores accounts, goals, steps, dated completions, event definitions, proof decisions, scores and server notifications. Preferences, reminder settings and pending recommendations are stored on the device. The backend calls OpenAI for planning, reward similarity checks and sampled-frame content moderation. The client uploads proof videos directly to private Amazon S3 storage using a short-lived URL issued by the backend.

| Path | Contents |
| --- | --- |
| `frontend/App.tsx`, `frontend/src/` | App entry point, screens, API client, navigation, scheduling, reminders and local state |
| `frontend/android/` | Android project, Gradle wrapper, app configuration and assets for native builds |
| `frontend/test/` | Planner draft, recurrence, progress, Calendar and recovery UI tests |
| `backend/src/` | Express server and routes, goal planning, scheduling, rewards, proof review and research modules |
| `backend/prisma/` | Prisma schema and checked-in SQL migrations, including event archival, step lifecycle and the recovery move ledger |
| `backend/test/` | Backend unit, HTTP integration and MCP tests |
| `backend/research-output/` | Frozen TDK scenarios, experiment records and research decisions |

## Prerequisites

- Project source and both `package-lock.json` files. Use **Node.js 22.13 or newer in the 22.x series** with npm. The thesis records Node.js 22.17.1 for its HTTP run. The current mobile dependency versions require Node.js 22.13 or later within that series.
- Docker Engine or Docker Desktop with the Compose v2 plugin, and free local ports `5432` and `4000` for the defaults below.
- Android Studio with the Android SDK, Platform-Tools and an Android Virtual Device, or a physical Android device. For a native build, use a JDK supported by the Android Gradle build, such as JDK 17, and install the SDK components requested by Gradle. The current dependency catalog specifies compile SDK 37, Build-Tools 37.0.0, target SDK 36 and NDK 27.1.12297006. Set `JAVA_HOME` and `ANDROID_HOME` and ensure `adb` is on your path. See the [Expo Android environment guide](https://docs.expo.dev/get-started/set-up-your-environment/?buildEnv=local&mode=development-build).
- Internet access for the initial dependency and toolchain downloads, and for live OpenAI and S3 features. The device must be able to reach the backend.

## Backend configuration

Create `backend/.env` from the following example. Replace the angle-bracketed placeholders before starting the server. Use the local Compose credentials from [docker-compose.yml](backend/docker-compose.yml) for the disposable development database. For another PostgreSQL server, use its connection URL and URL-encode special characters in the credentials.

```dotenv
DATABASE_URL="postgresql://<compose-user>:<compose-password>@127.0.0.1:5432/education_app?schema=public"
JWT_ACCESS_SECRET="<random-access-signing-secret>"
JWT_REFRESH_SECRET="<different-random-refresh-signing-secret>"
PORT=4000
SCHEDULING_TIMEZONE="Europe/Budapest"

# Enable live planning and content moderation
# OPENAI_API_KEY="<server-side-openai-key>"
# OPENAI_MODEL="gpt-4o-mini"

# Enable ranking proof uploads and review
# S3_REGION="<bucket-region>"
# S3_BUCKET="<private-bucket-name>"
# AWS_ACCESS_KEY_ID="<backend-iam-access-key-id>"
# AWS_SECRET_ACCESS_KEY="<backend-iam-secret-access-key>"
```

Generate each signing secret separately, for example with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep the values in backend configuration. The backend reads `backend/.env` when started from `backend/`. Keep credentials out of the frontend, Git and submission ZIP.

| Variable | Purpose and default |
| --- | --- |
| `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Required for backend startup |
| `PORT` | API port, default `4000` |
| `CORS_ORIGIN` | Optional browser origin, default `*`. Set the intended origin for a deployed browser client |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` | Default `15m` and `30d` |
| `SCHEDULING_TIMEZONE` | IANA time zone for the server’s civil date. An unset or invalid value falls back to the server time zone |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Key for live AI features and optional model override, default `gpt-4o-mini` |
| `S3_REGION`, `S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | All four are required for the proof storage client |
| `RECOVERY_OPENAI_API_KEY`, `RECOVERY_OPENAI_MODEL` | Optional TDK recovery model settings. The key falls back to `OPENAI_API_KEY` when unset. The recovery route defaults to `gpt-4o-mini-2024-07-18` |

### OpenAI setup

Set `OPENAI_API_KEY` to a key for the project you intend to use. Restart the backend after editing its environment. With a model override, use a Chat Completions model compatible with the planner’s strict JSON Schema request and image input for sampled-frame moderation. Generate an editable plan from **Home** to check the connection. Inference is billed by the provider. The planner request includes the account name and email with the goal description. Use a test account and synthetic goal text for demonstrations.

### AWS S3 setup

1. Create a general-purpose S3 bucket in the intended region. Keep Block Public Access enabled and use private objects.
2. Give the backend’s IAM principal `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` for the app’s object prefix. The policy resource is `arn:aws:s3:::YOUR_BUCKET/smartgoals/*`. The current backend creates its S3 client from the explicit access key pair in `backend/.env`. The credential configuration supports an access key ID and secret access key only.
3. Set `S3_REGION`, `S3_BUCKET`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`, then restart the backend. The mobile app uses a presigned `PUT` URL for upload. It separately submits the attempt to the API for review. Owner and administrator playback use temporary `GET` URLs. The original bucket and its objects stay private.
4. To check the setup, use a test account to complete an eligible AI Goal, choose **Rank**, submit a test video, then open it with an administrator account. Use the proof attempt status to distinguish a completed upload from a submitted review.

See the AWS guides for [presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) and [Block Public Access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html).

## Start PostgreSQL and the backend

Start Docker, configure `backend/.env`, and run these commands from the repository root:

```sh
cd backend
npm ci
docker compose up -d
docker compose exec db pg_isready -U app -d education_app
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

Wait for `pg_isready` to report that PostgreSQL accepts connections before running Prisma. The thesis uses `npm install` for dependency setup. `npm ci` is recommended here for a clean install from the checked-in lockfile. `npm run prisma:migrate` runs `prisma migrate dev` against your local development database. To apply only the committed migrations to a separate disposable test database, use `npx prisma migrate deploy` from `backend/`.

The Compose file starts PostgreSQL 16 with a named data volume and publishes the database port on the host. Its preconfigured database credentials are for local development. Keep the database port off public and untrusted networks. Only the API and Metro need to be reachable from a physical test phone.

Leave the backend running. Open `http://localhost:4000/health` or run `curl http://localhost:4000/health` from another terminal. An `{"ok":true}` response confirms API reachability. Sign in and open **Home** to verify an authenticated database read. Once dependencies and the schema are ready, subsequent launches need only `docker compose up -d` and `npm run dev` from `backend/`.

To run the compiled backend from `backend/`:

```sh
npm run build
npm start
```

## Start the Android app

### Android emulator

In a second terminal at the repository root:

```sh
cd frontend
npm ci
npm start
```

Start the Android emulator and press **a** in Expo to launch with a compatible Expo client. To compile and install the local Android app, stop the separate Metro session and run `npm run android` from `frontend/`. That command starts Metro as part of the build flow. For a subsequent JavaScript-only session, use `npm start` and open the installed app or compatible Expo client. The Android emulator sends API traffic to `http://10.0.2.2:4000` by default. Keep the backend running. The thesis also shows `npm install` as the frontend dependency setup command.

### Physical Android device

1. Put the phone and computer on the same local network. Find the computer’s LAN IP address.
2. In `frontend/.env.local`, set the public API origin, replacing the example address with the computer’s actual address. Restart Expo after editing the file.

   ```dotenv
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.100:4000
   ```

3. Allow the phone to reach the API port and Metro on the trusted local network. Check `http://YOUR_LAN_IP:4000/health` from the phone’s browser. For Expo Go, scan the Expo QR code if that client supports the installed SDK and native modules. For the native app, enable USB debugging, connect the phone and run `npm run android -- --device` from `frontend/`. Choose the device when prompted.
4. The Expo QR code connects the client to Metro. The API address comes from `EXPO_PUBLIC_API_BASE_URL`. Use HTTPS for a deployed API that carries bearer tokens. The thesis records emulator testing. Physical-device operation remains unverified.

Expo inlines `EXPO_PUBLIC_` values into the app. Use that prefix only for public configuration. See the [Expo environment variable guide](https://docs.expo.dev/guides/environment-variables/).

### First launch

Open the app and check **Profile** if a saved session is restored. Otherwise register or sign in. The registration password must have at least six characters. Open **Home** to check that today’s data loads. A new account starts with an empty activity list. Allow notifications for reminders and grant video access if Android requests it during ranking submission.

## Using SmartGoal

| Workflow | How it works |
| --- | --- |
| Home and Profile | Home shows today’s activities, the next goal and event, level and Goal Streak. Open **Details** for daily activities and the bell for the inbox. Profile contains account settings, interests, hobbies, theme, notification settings, Ranking Mode and personal progress. |
| Custom Goals | Open **Goals** and add a goal. Enter a title, an optional description and deadline, and any steps. Open a saved goal to edit available fields, explicitly complete it, give up, or delete it from the list. Completion is separate from step progress. |
| AI-assisted plans | Open **SmartGoal Planner** from Home. Describe the outcome and any days, durations or exclusions. Select Light, Normal or Hard and supply an optional deadline. Resolve any deadline conflict, then review and edit the proposal before saving. Intensity guides choices the user leaves open. The backend checks structured output, action coverage and date bounds, allows one repair, and attempts consolidation of compatible steps with a fallback to the first valid draft. |
| New-goal recommendations | In the Home inbox choose **New goal**. SmartGoal uses recent goals, steps, today’s activity and recent locally stored suggestions to propose a new goal. Edit and save the proposal, then accept it into Goals or reject it. Existing goals retain their schedules. |
| Step scheduling and progress | A step can have a description and a duration per occurrence. Use No Schedule, Once, Daily, Weekly, Monthly, Yearly or Custom Dates. Weekly and monthly rules allow multiple days. Mark or undo an active scheduled occurrence on the current server civil date. History shows Done and Missed dates. Replacing or deleting a saved step archives its old definition and preserves historical records. Goal progress uses completed versus expected occurrences, each with equal weight. Overall scheduled progress is hidden without a goal deadline. |
| Calendar and reminders | Create event definitions under **Calendar → Modify schedule**. Use inclusive date bounds and a same-day time interval. Edit or delete the series from the app. The API also supports excluding a single occurrence. Configure event, goal and step lead times in Profile. Event edits and deletions trigger a reminder rebuild. Device reminders, server proof decisions and new-goal recommendations appear in the inbox. |

### XP, Scores and Goal Streak

- Custom Goals award **zero XP and zero ranking scores**.
- A successful explicit completion of either goal type adds one to **Goal Streak**, including multiple completions on the same day. Gaps leave it steady. A recorded expiry or abandonment resets it. Step completion changes progress.
- Eligible AI Goal completion can award **XP** after the reward checks. XP contributes to the level and is independent of Ranking Mode. A ranking proof is optional.
- **Ranking Mode off** hides Scores in planner and goal previews and saves new AI Goals with zero ranking scores and no ranking eligibility. Turning Ranking Mode on exposes the Sport, Academy and Entertainment boards and the Scores badges. A draft generated with Ranking Mode off retains its signed zero score if reopened with the mode on.
- Displayed **Scores** in an AI proposal are estimates. Competitive scores are credited only after successful administrator approval of an eligible AI Goal’s video. The approval can award zero if the anti-farming or duplicate-award checks apply. Approval awards zero XP and leaves Goal Streak unchanged. Home’s ranking score sums the three fields.

### Ranking proof and administrator access

With Ranking Mode on, complete an eligible AI Goal and choose **Rank** within three days of completion. Read the requirement, record the achievement with the username and challenge code visible, then choose the video and submit it. The attempt moves from pending upload to pending review after submission. Check the proof screen or inbox for the decision. After rejection, review the feedback and retry if offered within the submission window.

New accounts have role `USER`. For a local demonstration, register a separate administrator test account, then use an authorised database operator to set that account’s `User.role` to `ADMIN` in the local test database. Run `npm run prisma:studio` from `backend/` to make that change, then close Studio. Sign out and sign back in to refresh the account role in the app. Open **Profile → Admin panel → Open** and review the pending attempt. Check identity, challenge, achievement and moderation, then approve or reject. Rejections need a reason. The normal workflow uses administrator decisions. Keep `ALLOW_MOCK_PROOF_REVIEW` unset for real reviews.

### Authentication and data handling

Passwords are hashed with bcrypt. Protected requests use a short-lived access JWT. The server rotates the refresh token and stores its digest. Concurrent client calls share a refresh, then retry with the new access token. The app restores tokens from SecureStore and clears the session when refresh is rejected. Protected routes check account ownership or administrator authority as appropriate. Signed AI suggestions are scoped to the account and accepted once. Dated completion and proof settlement use transaction and duplicate-award guards.

## TDK research

The recovery pipeline builds snapshots of missed, completed and future step occurrences. The deterministic planner searches for feasible dates under workload and availability limits. The LLM variants propose assignments and the verifier evaluates them against date-level constraints. The Hybrid runner compares verified rule and model proposals and can consolidate candidates. Provisional proposals are retained separately and cannot be applied through the app.

The authenticated API under `/auth/goals/:goalId/recovery` provides `GET /context`, `POST /plans` and `POST /apply`. Active goals can recover all eligible misses or the misses of specific steps passed as `selectedStepIds` to `POST /plans`. Each plan covers up to 100 selected misses within the 14-day lookback and 366-day planning horizon. Workload includes the other activities of the same goal. Apply rechecks the signed scope, constraints, and current state under the goal lock. The ledger preserves the original recurrence and existing completions. A step can occur once per civil date, including recovered occurrences. Goal or step edits that would orphan pending moved occurrences are rejected. Completing a moved occurrence updates progress like an ordinary step occurrence.

Product recovery checks each selected step for enough free dates through a known deadline. A proven shortage rules out full recovery without model calls and includes `dateShortfalls` with the affected step IDs and date counts. The check uses known availability and existing reservations. When the bound cannot prove a shortage, the existing planner evaluates the request. Historical research runs keep their original planner configuration.

After a deterministic proof rules out full recovery, the product searches occurrence subsets with up to 16 Rule probes and 2,048 search nodes, with no additional model calls. Each verified partial plan reserves only the moves the user confirms. Other selected misses stay in the original schedule. Candidates are ranked by coverage and then by the existing quality metrics. The result is the best verified coverage found within the search budget. A search without a candidate reports `SEARCH_FAILED` unless deterministic evidence rules out every selected occurrence.

Recorded TDK work includes manual baselines, frozen Phase 3A–3F scenarios, Rule/LLM/Hybrid comparisons, date-level coverage and feasibility, timing, model-call and token metrics, and direct/MCP replay. The standalone MCP stdio service uses frozen cases and exposes context, rule generation and verification. It requires no database or model key. It is separate from the authenticated product MCP server mounted at `/mcp`.

The product server authenticates with revocable `sgmcp_` credentials. Read scope covers goal context and recovery computation. Write scope is optional. An external agent can retrieve recovery context and submit a candidate for date-level verification. `prepare_recovery_application` stores a pending proposal only when that verdict is `PASS` and the credential includes write scope. The tool does not write the recovery moves. The person reviews the proposal in the browser and applies it with a separate authenticated action. Apply recomputes the state under the goal lock. A consumed, expired, or mismatched proposal is rejected, so the same proposal cannot be applied twice. This is not OAuth. Live inline rendering of the MCP App card was not confirmed. Matching direct and MCP payloads on the fixture server does not show that a model reasons better because the call used MCP.

Read [Experiment history](backend/research-output/EXPERIMENT_HISTORY.md), [Research decisions](backend/research-output/RESEARCH_DECISIONS.md), [Research audit](backend/research-output/TDK_RESEARCH_AUDIT.md), and [the navigation guide](docs/TDK_RESEARCH_NAVIGATION_GUIDE.md) before changing the research tree. The implementation freeze is tag `tdk-implementation-final-v1`.

The Level 1 integration covers date-level rescheduling within a goal. Recovery of an already moved occurrence, cross-goal capacity, and estimation of unknown durations remain outside that implementation. The fixture studies measure planner behaviour. They do not establish an effect on motivation, learning or real-user completion. Longitudinal evaluation, predictive interventions and deeper behaviour adaptation are research proposals.

## Tests and verification

The [TDK Android recovery acceptance guide](RECOVERY_ANDROID_ACCEPTANCE.md) provides 15 seeded scenarios, an isolated database setup, and a REST validator.

Run the following from `backend/` after installing dependencies and generating Prisma Client. The unit tests use the required backend configuration values from a local test environment. They do not require live OpenAI or S3 credentials.

```sh
npm run build
npm test
npm run test:mcp
```

From `frontend/`, run `npx tsc --noEmit`. Run the frontend unit tests from the repository root using the installed backend `tsx` runner. In a POSIX shell:

```sh
./backend/node_modules/.bin/tsx --test frontend/test/*.test.ts frontend/src/motivation/completionMessage.test.ts
```

In Windows PowerShell, from the repository root:

```powershell
$frontendTests = @(Get-ChildItem frontend/test -Filter '*.test.ts' | ForEach-Object { $_.FullName })
$frontendTests += (Resolve-Path frontend/src/motivation/completionMessage.test.ts).Path
& .\backend\node_modules\.bin\tsx.cmd --test @frontendTests
```

For HTTP integration, use an isolated PostgreSQL 16 test database. Set `DATABASE_URL` and disposable JWT signing secrets for that test process. From `backend/`:

```sh
npx prisma migrate deploy
node --import tsx --test test/completionHttp.integration.ts test/customDatesHttp.integration.ts
```

These tests write and clean up fixture records. For the TDK recovery HTTP test, use a separate loopback database at `127.0.0.1`, with database name `smartgoal_recovery_381_test` and user `smartgoal_recovery_test`. Set `SMARTGOAL_ISOLATED_RECOVERY_DB` to that database’s port, apply the migrations there, and run `node --import tsx --test test/recoveryHttp.integration.ts`. That test uses mocked model replies. The thesis’s separate `test_evidence/` directory records its historical runs. The report’s count of 30 migrations refers to the test run at that time. The current repository includes 35 checked-in migrations.

For research, run from `backend/`:

```sh
npm run research:pipeline
npm run --silent research:mcp
npm run research:experiment -- --recorded-at 2026-11-22T00:18:00.000Z --out tmp/tdk-manual
npm run research:rule -- --recorded-at 2026-11-22T00:35:00.000Z --out tmp/tdk-rule
npm run research:llm -- --recorded-at 2026-11-22T00:57:00.000Z --mock --out tmp/tdk-llm
```

The example timestamps reproduce recorded experiment settings and the commands write new output under the ignored `backend/tmp/` directory. The MCP command waits for a connected stdio client. For a progress snapshot, run `npm run research:snapshot -- --goal-id YOUR_TEST_GOAL_ID --time-zone Europe/Budapest --as-of YYYY-MM-DD` against a test database, substituting a real test date. See the research decisions for live capture and replay. Live calls require explicit selection and credentials.

## Known limitations

- The thesis evaluates selected Android emulator workflows. Wider device coverage and long-term user outcomes remain unverified. Reminder delivery depends on device permissions, the clock and OS behaviour.
- Model suggestions can misinterpret a deadline, propose unnecessary work or return a schedule with no occurrence inside a short goal window. The backend validates schedules and attempts one repair. Review the draft before saving.
- The thesis describes the local recommendation decision history. The current accept/reject flows remove the acted-on recommendation from the device store. Novelty prompts can use suggestions still in that store. The app does not collect persistent feedback for a longitudinal study.
- For a single-occurrence Calendar exclusion, always send `scope=single` and a `date` in `YYYY-MM-DD` form. The current API falls through to series deletion if `scope=single` is sent without a date.
- Content moderation uses sampled video frames. If screening fails, the review may show a diagnostic note. Administrators remain responsible for checking the complete evidence.
- Development backend runs can write the latest planner request and raw output to `backend/tmp/planner-review-debug.json`. Use synthetic inputs for testing and keep the dump out of Git and submission archives.

## Submission files

Keep both package manifests and lockfiles, all source, native Android configuration and build prerequisites, Prisma schema and all migrations, tests, and approved fixtures required by the test commands. Keep `frontend/android/app/debug.keystore` for the current Android build. Gradle explicitly references this development signing fixture. Use a separate signing identity for production distribution.

Exclude local `.env` files, actual credentials, private signing keys, presigned URLs, user data or videos, database files and dumps, Git metadata, machine settings, debug or test dumps, dependency directories, and build outputs. Preserve TDK capture and replay archives separately when packaging a Bachelor-only ZIP. The current backend build retains research source dependencies. Keep these fixtures under `backend/research-output/` to run the checked-in unit and MCP tests from the ZIP:

- `phase3a/phase3a-manual.summary.json`
- `phase3d/phase3d-scenarios.tasks.json`
- `phase3e/phase3e-scenarios.tasks.json`
- `phase3f/phase3f-scenarios.tasks.json`
- `phase3f/phase3f-scenarios.references.json`

## Author

Vu Ha Tuyen · [GitHub](https://github.com/vhatuyen04)
