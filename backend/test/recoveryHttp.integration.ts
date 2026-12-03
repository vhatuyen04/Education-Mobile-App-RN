import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';

test('recovery API preserves obligation identity and applies verified plans under the goal lock', { timeout: 90_000 }, async t => {
  const connection = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
  assert.equal(connection.hostname, '127.0.0.1');
  assert.equal(connection.username, 'smartgoal_recovery_test');
  assert.equal(connection.pathname, '/smartgoal_recovery_381_test');
  assert.ok(connection.port && connection.port === process.env.SMARTGOAL_ISOLATED_RECOVERY_DB, 'An explicit disposable cluster port is required');

  process.env.SCHEDULING_TIMEZONE = 'UTC';
  process.env.RECOVERY_OPENAI_API_KEY = 'mock-recovery';
  process.env.RECOVERY_OPENAI_MODEL = 'mock-recovery-model';
  process.env.OPENAI_MODEL = 'unchanged-production-model';
  const realFetch = globalThis.fetch;
  const calls: string[] = [];
  const budgets: number[] = [];
  const prompts: string[] = [];
  let providerUnavailable = false;
  let replies: string[][] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === '127.0.0.1') return realFetch(input, init);
    assert.equal(url.href, 'https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    calls.push(body.model);
    budgets.push(body.max_tokens);
    prompts.push(body.messages[1]?.content);
    assert.equal(body.model, 'mock-recovery-model');
    assert.doesNotMatch(JSON.stringify(body.messages), /private weekly title|private activity|expectedFeasibility/);
    if (providerUnavailable) return Response.json({}, { status: 503 });
    const assignments = (replies.shift() ?? []).map((recoveryDate, index) => ({ itemId: 'R' + (index + 1), recoveryDate }));
    return Response.json({ choices: [{ message: { content: JSON.stringify({ feasibility: 'FEASIBLE', assignments }) } }] });
  };

  const { prisma } = await import('../src/utils/prisma.js');
  const { createServer } = await import('../src/serverFactory.js');
  const { signAccessToken } = await import('../src/auth/tokens.js');
  const { getConfig } = await import('../src/utils/config.js');
  const { isStepScheduledOnCivilDay } = await import('../src/goals/recurrenceSchedule.js');
  const todayUtc = Date.parse(new Date().toISOString().slice(0, 10));
  const date = (offset: number) => new Date(todayUtc + offset * 86_400_000);
  const civil = (offset: number) => date(offset).toISOString().slice(0, 10);
  const email = 'recovery-http-' + Date.now();
  const owner = await prisma.user.create({ data: { email: email + '@example.test', passwordHash: 'test', xp: 17, goalStreakDays: 3 } });
  const other = await prisma.user.create({ data: { email: email + '-other@example.test', passwordHash: 'test' } });
  const token = signAccessToken(owner.id, 'USER');
  const otherToken = signAccessToken(other.id, 'USER');
  function signClaims(claims: object) {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = createHmac('sha256', getConfig().jwtAccessSecret).update('smartgoal:recovery-apply:v1\0').update(payload).digest('base64url');
    return payload + '.' + signature;
  }
  const server = createServer().app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;
  async function api(method: string, path: string, body?: unknown, bearer: string | null = token) {
    const response = await fetch(base + '/auth' + path, {
      method,
      headers: { ...(bearer ? { authorization: 'Bearer ' + bearer } : {}), 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json() };
  }
  async function fixture(repeat = 'weekly', userId = owner.id) {
    const goal = await prisma.goal.create({ data: { userId, title: 'private weekly title', createdAt: date(-40), dueAt: date(17) } });
    const step = await prisma.goalStep.create({ data: {
      goalId: goal.id, text: 'private activity', createdAt: date(-40), repeat, repeatDay: repeat === 'weekly' ? date(2).getUTCDay() : null,
      durationMinutes: 25,
    } });
    return { goal, step, path: '/goals/' + goal.id, recovery: '/goals/' + goal.id + '/recovery' };
  }

  try {
    const weekly = await fixture();
    await prisma.goalStepCompletion.create({ data: { stepId: weekly.step.id, date: date(-19) } });
    const before = await api('GET', weekly.path);
    assert.equal(before.data.goal.progressPct, 11.11);
    const context = await api('GET', weekly.recovery + '/context');
    assert.equal(context.status, 200);
    assert.equal(context.data.canPlan, true);
    assert.deepEqual(context.data.scope, {
      missedWindowDays: 14, workload: 'goal_only', olderMissesNotAssessed: true, coverage: 'eligible_misses_in_window',
      planningHorizonDays: 366, maxOccurrences: 100, repeatedRecoverySupported: false,
    });
    assert.deepEqual(context.data.eligible.map((item: { missedDate: string }) => item.missedDate), [civil(-12), civil(-5)]);
    assert.equal(context.data.snapshot.steps[0].taskDurationMinutes, 25);
    assert.equal((await api('GET', weekly.recovery + '/context', undefined, null)).status, 401);
    assert.equal((await api('GET', weekly.recovery + '/context', undefined, otherToken)).status, 404);
    assert.equal((await api('POST', weekly.recovery + '/plans', { dailyWorkloadLimitMinutes: 30 }, otherToken)).status, 404);

    replies = [[civil(2), civil(3)], [civil(8), civil(15)]];
    const generated = await api('POST', weekly.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 });
    assert.equal(generated.status, 200);
    assert.equal(generated.data.outcome, 'VERIFIED_WINDOW_RECOVERY');
    assert.equal(generated.data.recommendedCandidateId, generated.data.candidates[0].id);
    assert.deepEqual(calls, ['mock-recovery-model', 'mock-recovery-model']);
    assert.equal(process.env.OPENAI_MODEL, 'unchanged-production-model');
    assert.equal(generated.data.diagnostics[1].verdict, 'FAIL');
    assert.ok(generated.data.diagnostics[1].violationCodes.includes('SAME_STEP_DATE_OCCUPIED'));
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: weekly.goal.id } }), 0);
    assert.deepEqual(generated.data.candidates.map((candidate: { source: string }) => candidate.source), ['A', 'C']);
    const { applyToken } = generated.data.candidates.find((candidate: { source: string }) => candidate.source === 'C');
    const [payload, signature] = applyToken.split('.');
    const flipped = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
    assert.equal((await api('POST', weekly.recovery + '/apply', { applyToken: payload + '.' + flipped })).status, 400);
    const expired = { ...JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')), expiresAt: Date.now() - 1 };
    const expiredPayload = Buffer.from(JSON.stringify(expired)).toString('base64url');
    const expiredSignature = createHmac('sha256', getConfig().jwtAccessSecret).update('smartgoal:recovery-apply:v1\0').update(expiredPayload).digest('base64url');
    assert.equal((await api('POST', weekly.recovery + '/apply', { applyToken: expiredPayload + '.' + expiredSignature })).status, 409);
    const otherGoal = await fixture('weekly', other.id);
    assert.equal((await api('POST', otherGoal.recovery + '/apply', { applyToken }, otherToken)).status, 400);

    const racing = await Promise.all([api('POST', weekly.recovery + '/apply', { applyToken }), api('POST', weekly.recovery + '/apply', { applyToken })]);
    assert.deepEqual(racing.map(result => result.status).sort(), [201, 409]);
    const applied = racing.find(result => result.status === 201)!;
    assert.deepEqual(applied.data.moves.map((move: { recoveryDate: string }) => move.recoveryDate), [civil(8), civil(15)]);
    assert.equal(applied.data.context.eligible.length, 0);
    assert.equal(applied.data.context.canPlan, false);
    assert.equal((await api('GET', weekly.path)).data.goal.progressPct, before.data.goal.progressPct);
    const listed = (await api('GET', '/goals')).data.goals.find((goal: { id: string }) => goal.id === weekly.goal.id);
    assert.deepEqual(listed.recoveryOccurrences, applied.data.moves.map((row: object) => ({
      ...row, text: 'private activity', done: false, archived: false,
    })));
    assert.ok(!(await api('GET', '/goals', undefined, otherToken)).data.goals.some((goal: { id: string }) => goal.id === weekly.goal.id));
    assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: weekly.step.id } }), weekly.step);
    assert.deepEqual((await prisma.goalStepCompletion.findMany({ where: { stepId: weekly.step.id } })).map(row => row.date), [date(-19)]);
    const history = await api('GET', weekly.path + '/steps/' + weekly.step.id + '/history');
    assert.equal(history.data.step.recoveryMoves.length, 2);
    assert.deepEqual(history.data.movedMisses.map((row: { missedDate: string; originalStatus: string }) =>
      [row.missedDate, row.originalStatus]).sort(), [[civil(-12), 'MISSED'], [civil(-5), 'MISSED']].sort());
    assert.ok(history.data.occurrences.some((row: { date: string; status: string }) => row.date === civil(8) && row.status === 'FUTURE'));
    assert.ok(!history.data.occurrences.some((row: { date: string }) => row.date === civil(-12)));
    assert.equal((await api('PUT', weekly.path, { dueAt: date(3) })).status, 409);
    assert.equal((await api('DELETE', weekly.path + '/steps/' + weekly.step.id)).status, 409);

    const todayGoal = await fixture();
    const plannedToday = await api('POST', todayGoal.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 });
    const applyToday = plannedToday.data.candidates[0].applyToken;
    assert.equal((await api('POST', todayGoal.recovery + '/apply', { applyToken: applyToday })).status, 201);
    const dashboard = await api('GET', '/dashboard');
    assert.ok(dashboard.data.todaySteps.some((row: { id: string; recoveryToday?: boolean }) => row.id === todayGoal.step.id && row.recoveryToday));
    const completionPath = todayGoal.path + '/steps/' + todayGoal.step.id + '/completion';
    for (let i = 0; i < 2; i++) assert.equal((await api('POST', completionPath, { date: date(0), done: true })).status, 200);
    assert.equal((await api('POST', completionPath, { date: date(-12), done: true })).status, 409);
    assert.equal(await prisma.goalStepCompletion.count({ where: { stepId: todayGoal.step.id } }), 1);
    const rewards = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    assert.equal(rewards.xp, 17);
    assert.equal(rewards.goalStreakDays, 3);

    assert.equal((await api('PUT', todayGoal.path, { completed: true })).status, 200);
    assert.equal((await api('PUT', todayGoal.path, { completed: true })).status, 409);
    const completedRewards = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    assert.equal(completedRewards.xp, 17);
    assert.equal(completedRewards.goalStreakDays, 4);

    await t.test('final recovered obligation reaches 100% and explicit completion awards eligible XP and streak once', async () => {
      const goal = await prisma.goal.create({ data: {
        userId: other.id, title: 'Write a research methods chapter', createdAt: date(-3), dueAt: date(0),
        requirementSource: 'AI', rankField: 'Academy', difficultyScore: 60, pointsAwarded: 11, xpAwarded: 37,
      } });
      const step = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Write the methods draft', createdAt: date(-3), dueAt: date(-1), durationMinutes: 25,
      } });
      const ordinary = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Check the outline', createdAt: date(-3), dueAt: date(-2), durationMinutes: 10,
      } });
      await prisma.goalStepCompletion.create({ data: { stepId: ordinary.id, date: date(-2) } });
      const baseline = () => prisma.user.findUniqueOrThrow({
        where: { id: other.id }, select: { xp: true, goalStreakDays: true, lastGoalCompletedAt: true, academyScore: true },
      });
      const initialRewards = await baseline();
      const path = '/goals/' + goal.id;
      const request = (method: string, suffix: string, body?: unknown) => api(method, path + suffix, body, otherToken);
      const plans = await request('POST', '/recovery/plans', {
        availability: { unavailableDates: [], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 45 } },
      });
      assert.equal(plans.status, 200);
      const verified = plans.data.candidates.find((row: { id: string }) => row.id === plans.data.recommendedCandidateId);
      assert.deepEqual(verified.moves, [{ stepId: step.id, missedDate: civil(-1), recoveryDate: civil(0) }]);
      assert.equal((await request('POST', '/recovery/apply', { applyToken: verified.applyToken })).status, 201);
      assert.deepEqual(await baseline(), initialRewards);
      assert.equal((await request('GET', '')).data.goal.progressPct, 50);

      const completionPath = '/steps/' + step.id + '/completion';
      const historyPath = '/steps/' + step.id + '/history';
      const wrongDayQueries = [
        { day: civil(-1), zone: 'America/Los_Angeles' },
        { day: civil(1), zone: 'Pacific/Kiritimati' },
      ];
      for (const { day, zone } of wrongDayQueries) {
        const dashboard = await api('GET', '/dashboard?clientToday=' + day + '&timeZone=' + zone, undefined, otherToken);
        const row = dashboard.data.todaySteps.find((item: { id: string }) => item.id === step.id);
        assert.equal(dashboard.data.recoveryAsOf, civil(0));
        assert.equal(row.scheduledDate, civil(0));
        assert.equal(row.recoveryToday, true);
        assert.equal(row.doneToday, false);
        assert.equal(dashboard.data.nextGoal.id, goal.id);
        assert.equal(dashboard.data.nextGoal.todayPct, 0);
        assert.equal((await request('POST', completionPath, { date: day + 'T00:00:00.000Z', done: true, timeZone: zone })).status, 409);
      }
      const historyBefore = (await request('GET', historyPath + '?timeZone=Pacific/Kiritimati')).data;
      assert.equal(historyBefore.today, civil(0));
      assert.equal(historyBefore.scheduledToday, true);
      assert.equal(historyBefore.doneToday, false);
      for (const { zone } of wrongDayQueries) {
        assert.equal((await request('POST', completionPath, { date: date(0), done: true, timeZone: zone })).status, 200);
      }
      assert.deepEqual((await prisma.goalStepCompletion.findMany({ where: { stepId: step.id } })).map(row => row.date), [date(0)]);
      const detail = (await request('GET', '?timeZone=Pacific/Kiritimati')).data.goal;
      assert.equal(detail.progressPct, 100);
      assert.equal(detail.completed, false);
      assert.deepEqual(await baseline(), initialRewards);

      const dashboard = (await api('GET', '/dashboard?clientToday=' + civil(1), undefined, otherToken)).data;
      assert.equal(dashboard.nextGoal.progressPct, 100);
      assert.equal(dashboard.nextGoal.todayPct, 100);
      assert.equal(dashboard.todaySteps.find((row: { id: string }) => row.id === step.id).doneToday, true);
      const listed = (await api('GET', '/goals?timeZone=America/Los_Angeles', undefined, otherToken)).data.goals
        .find((row: { id: string }) => row.id === goal.id);
      assert.equal(listed.progressPct, 100);
      assert.deepEqual(listed.recoveryOccurrences, [{ ...verified.moves[0], text: step.text, done: true, archived: false }]);
      const history = (await request('GET', historyPath)).data;
      assert.deepEqual(history.movedMisses, [{ missedDate: civil(-1), recoveryDate: civil(0), originalStatus: 'MISSED' }]);
      assert.ok(history.occurrences.some((row: { date: string; status: string }) => row.date === civil(0) && row.status === 'DONE'));
      assert.ok(!history.completionDates.includes(civil(-1)));

      const complete = await request('PUT', '', { completed: true });
      assert.equal(complete.status, 200);
      assert.equal(complete.data.goal.completed, true);
      assert.deepEqual(complete.data.rewardsApplied, { xp: 37, points: 0 });
      const rewards = await baseline();
      assert.equal(rewards.xp, initialRewards.xp + 37);
      assert.equal(rewards.goalStreakDays, initialRewards.goalStreakDays + 1);
      assert.ok(rewards.lastGoalCompletedAt);
      assert.equal(rewards.academyScore, initialRewards.academyScore);
      assert.equal((await request('PUT', '', { completed: true })).status, 409);
      assert.deepEqual(await baseline(), rewards);
      const completed = (await request('GET', '')).data.goal;
      assert.equal(completed.completed, true);
      assert.equal(completed.progressPct, 100);
      assert.equal((await request('GET', '/recovery/context')).data.canPlan, false);
    });

    await t.test('monthly recovery preserves recurrence and rejects a collision with the next native date', async () => {
      const repeatDay = date(-1).getUTCDate();
      const nativeDate = Array.from({ length: 34 }, (_, index) => index + 1)
        .find(offset => isStepScheduledOnCivilDay({ repeat: 'monthly', repeatDay }, civil(offset)));
      assert.ok(nativeDate);
      const goal = await prisma.goal.create({ data: {
        userId: owner.id, title: 'Monthly check', createdAt: date(-5), dueAt: date(nativeDate + 2),
      } });
      const step = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Review the journal', createdAt: date(-5), repeat: 'monthly', repeatDay, durationMinutes: 25,
      } });
      const path = '/goals/' + goal.id;
      const recoveryPath = path + '/recovery';
      const context = (await api('GET', recoveryPath + '/context')).data;
      assert.equal(context.canPlan, true);
      assert.deepEqual(context.eligible, [{ stepId: step.id, missedDate: civil(-1) }]);
      replies = [[civil(nativeDate)], [civil(0)]];
      const plans = await api('POST', recoveryPath + '/plans', { dailyWorkloadLimitMinutes: 45 });
      assert.equal(plans.status, 200);
      assert.ok(plans.data.diagnostics[1].violationCodes.includes('SAME_STEP_DATE_OCCUPIED'));
      const plan = plans.data.candidates.find((row: { source: string }) => row.source === 'A');
      assert.deepEqual(plan.moves, [{ stepId: step.id, missedDate: civil(-1), recoveryDate: civil(0) }]);
      assert.equal((await api('POST', recoveryPath + '/apply', { applyToken: plan.applyToken })).status, 201);
      assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: step.id } }), step);
      const history = (await api('GET', path + '/steps/' + step.id + '/history')).data;
      assert.ok(history.scheduledToday);
      const effective = (await api('GET', recoveryPath + '/context')).data;
      assert.ok(effective.snapshot.occurrences.some((row: { stepId: string; date: string; status: string }) =>
        row.stepId === step.id && row.date === civil(nativeDate) && row.status === 'FUTURE'));
    });

    await t.test('ordinary goals retain the client dashboard date and get no recovery metadata', async () => {
      const goal = await prisma.goal.create({ data: { userId: owner.id, title: 'Ordinary', createdAt: date(-2), dueAt: date(3) } });
      const step = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Future task', createdAt: date(-2), dueAt: date(1), durationMinutes: 10,
      } });
      const path = '/goals/' + goal.id;
      assert.equal((await api('GET', path + '/recovery/context')).data.canPlan, false);
      const authoritativeDay = (await api('GET', '/dashboard?clientToday=' + civil(0))).data;
      assert.ok(!authoritativeDay.todaySteps.some((row: { id: string }) => row.id === step.id));
      const clientDay = (await api('GET', '/dashboard?clientToday=' + civil(1))).data;
      const row = clientDay.todaySteps.find((entry: { id: string }) => entry.id === step.id);
      assert.equal(row.scheduledDate, undefined);
      assert.equal(row.recoveryToday, undefined);
      const listed = (await api('GET', '/goals')).data.goals.find((entry: { id: string }) => entry.id === goal.id);
      assert.equal(listed.recoveryOccurrences, undefined);
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(-1) } });
      await prisma.goalStep.update({ where: { id: step.id }, data: { dueAt: date(-1) } });
      const expired = (await api('GET', path + '/recovery/context')).data;
      assert.equal(expired.eligible.length, 1);
      assert.equal(expired.canPlan, false);
    });

    const earlierRecovery = await fixture();
    await prisma.goalRecoveryMove.create({ data: {
      goalId: earlierRecovery.goal.id, stepId: earlierRecovery.step.id, missedDate: date(-12), recoveryDate: date(-4),
    } });
    const onceOnly = (await api('GET', earlierRecovery.recovery + '/context')).data;
    assert.ok(onceOnly.snapshot.occurrences.some((row: { date: string; status: string }) => row.date === civil(-4) && row.status === 'MISSED'));
    assert.deepEqual(onceOnly.eligible.map((item: { missedDate: string }) => item.missedDate), [civil(-5)]);

    const daily = await fixture('daily');
    const previousCalls = calls.length;
    const occupied = await api('POST', daily.recovery + '/plans', { dailyWorkloadLimitMinutes: 60 });
    assert.equal(occupied.status, 200);
    assert.equal(occupied.data.outcome, 'INFEASIBLE');
    assert.deepEqual(occupied.data.candidates, []);
    assert.equal(calls.length, previousCalls);

    const stale = await fixture();
    const background = await prisma.goalStep.create({ data: {
      goalId: stale.goal.id, text: 'Existing task', dueAt: date(0), createdAt: date(-1), durationMinutes: 10,
    } });
    const staleToken = (await api('POST', stale.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 })).data.candidates[0].applyToken;
    const staleStepPath = stale.path + '/steps/' + background.id + '/completion';
    assert.equal((await api('POST', staleStepPath, { date: date(0), done: true })).status, 200);
    assert.equal((await api('POST', stale.recovery + '/apply', { applyToken: staleToken })).status, 409);
    const deadlineToken = (await api('POST', stale.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 })).data.candidates[0].applyToken;
    assert.equal((await api('PUT', stale.path, { dueAt: date(16) })).status, 200);
    assert.equal((await api('POST', stale.recovery + '/apply', { applyToken: deadlineToken })).status, 409);

    const concurrent = await fixture();
    const concurrentToken = (await api('POST', concurrent.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 })).data.candidates[0].applyToken;
    let signalLocked!: () => void;
    let releaseEdit!: () => void;
    const locked = new Promise<void>(resolve => { signalLocked = resolve; });
    const released = new Promise<void>(resolve => { releaseEdit = resolve; });
    const edit = prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Goal" WHERE id = ${concurrent.goal.id} FOR UPDATE`;
      signalLocked();
      await released;
      await tx.goal.update({ where: { id: concurrent.goal.id }, data: { dueAt: date(16) } });
    });
    try {
      await Promise.race([locked, edit]);
      const pendingApply = api('POST', concurrent.recovery + '/apply', { applyToken: concurrentToken });
      releaseEdit();
      assert.equal((await pendingApply).status, 409);
    } finally {
      releaseEdit();
      await edit;
    }
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: concurrent.goal.id } }), 0);

    const incomplete = await fixture();
    replies = [[civil(0), civil(1)], [civil(0), civil(1)]];
    const unknown = await api('POST', incomplete.recovery + '/plans', { availability: null });
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.data.candidates, []);
    assert.equal(unknown.data.provisional.length, 1);
    assert.equal(unknown.data.provisional[0].verification.dateVerdict, 'UNKNOWN');
    assert.equal(unknown.data.provisional[0].applyToken, undefined);
    replies = [[civil(0), civil(1)], [civil(0), civil(1)]];
    const unrestricted = await api('POST', incomplete.recovery + '/plans', { availability: null, unrestrictedWorkload: true });
    assert.equal(unrestricted.status, 200);
    assert.deepEqual(unrestricted.data.candidates, []);
    assert.deepEqual(unrestricted.data.provisional[0].verification.notEvaluated, ['AVAILABILITY']);
    assert.equal((await api('POST', incomplete.recovery + '/plans', { unrestrictedWorkload: true, dailyWorkloadLimitMinutes: 45 })).status, 400);

    await t.test('four blocked daily squat misses prove infeasibility with or without a time limit', async () => {
      const { goal, step, recovery } = await fixture('daily');
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(34) } });
      await prisma.goalStep.update({ where: { id: step.id }, data: {
        text: 'Perform daily squats', createdAt: date(-4), durationMinutes: 30,
      } });
      await prisma.goalStep.createMany({ data: [
        { goalId: goal.id, text: 'Background daily step', createdAt: date(-4), repeat: 'daily', durationMinutes: 5 },
        { goalId: goal.id, text: 'Unscheduled step', createdAt: date(-3) },
        { goalId: goal.id, text: 'Archived unscheduled step', createdAt: date(-3), archivedAt: date(-1) },
        { goalId: goal.id, text: 'Older archived unscheduled step', createdAt: date(-4), archivedAt: date(-2) },
      ] });
      const initial = await api('GET', recovery + '/context');
      assert.equal(initial.status, 200);
      const { snapshot, eligible } = initial.data as import('../src/goals/recoveryContext.js').RecoveryContext;
      assert.equal(snapshot.steps.filter(row => row.occurrenceStatus === 'unscheduled').length, 3);
      assert.deepEqual(eligible.filter(row => row.stepId === step.id).map(row => row.missedDate), [-4, -3, -2, -1].map(civil));
      const occupied = snapshot.occurrences.filter(row => row.stepId === step.id && row.date >= civil(0));
      assert.deepEqual(occupied.map(row => row.date), Array.from({ length: 35 }, (_, index) => civil(index)));

      const before = calls.length;
      for (const workload of [{ status: 'LIMITED', minutes: 45 }, { status: 'UNRESTRICTED' }]) {
        const response = await api('POST', recovery + '/plans', {
          selectedStepIds: [step.id], availability: { unavailableWeekdays: [], unavailableDates: [], workload },
        });
        assert.equal(response.status, 200);
        assert.equal(response.data.outcome, 'INFEASIBLE');
        assert.deepEqual(response.data.ruleReasons, ['step_exceeds_available_days']);
        assert.deepEqual(response.data.dateShortfalls, [{ stepId: step.id, requiredDates: 4, availableDates: 0 }]);
        assert.deepEqual(response.data.candidates, []);
        assert.deepEqual(response.data.provisional, []);
        assert.deepEqual(response.data.diagnostics.slice(1).map((row: { status: string; reason: string }) => [row.status, row.reason]),
          [['skipped', 'proven_infeasible'], ['skipped', 'proven_infeasible']]);
      }
      assert.equal(calls.length, before);
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 0);

      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(366) } });
      assert.equal((await api('POST', recovery + '/plans', { selectedStepIds: [step.id] })).status, 409);
      assert.equal(calls.length, before);

      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: null } });
      const openGoal = await api('POST', recovery + '/plans', {
        selectedStepIds: [step.id],
        availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
      });
      assert.equal(openGoal.status, 200);
      assert.equal(openGoal.data.outcome, 'INSUFFICIENT_INFORMATION');
      assert.ok(openGoal.data.ruleReasons.includes('missing_deadline'));
      assert.equal(openGoal.data.dateShortfalls, undefined);
    });

    await t.test('date bound includes today and the deadline and respects blocked dates and weekdays', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(1) } });
      const selectedStepIds = [step.id];
      const workload = { status: 'UNRESTRICTED' };
      const before = calls.length;
      for (const blocked of [
        { unavailableDates: [civil(1)], unavailableWeekdays: [] },
        { unavailableDates: [], unavailableWeekdays: [date(0).getUTCDay()] },
      ]) {
        const response = await api('POST', recovery + '/plans', { selectedStepIds, availability: { ...blocked, workload } });
        assert.equal(response.status, 200);
        assert.equal(response.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
        assert.deepEqual(response.data.dateShortfalls, [{ stepId: step.id, requiredDates: 2, availableDates: 1 }]);
        assert.equal(response.data.candidates[0].moves.length, 1);
      }
      assert.equal(calls.length, before);
      const response = await api('POST', recovery + '/plans', {
        selectedStepIds, availability: { unavailableDates: [], unavailableWeekdays: [], workload },
      });
      assert.equal(response.status, 200);
      assert.equal(response.data.outcome, 'VERIFIED_WINDOW_RECOVERY');
      assert.deepEqual(response.data.candidates[0].moves.map((row: { recoveryDate: string }) => row.recoveryDate), [civil(0), civil(1)]);
      assert.equal(response.data.dateShortfalls, undefined);
      assert.equal(response.data.partialSearch, undefined);
      const { version, requestedScopeHash, moves, ...legacy } = JSON.parse(
        Buffer.from(response.data.candidates[0].applyToken.split('.')[0], 'base64url').toString('utf8'),
      );
      assert.equal(version, 3);
      assert.match(requestedScopeHash, /^[a-f0-9]{64}$/);
      const assignments = moves.map((row: { recoveryDate: string }, index: number) => ({ itemId: 'R' + (index + 1), recoveryDate: row.recoveryDate }));
      assert.equal((await api('POST', recovery + '/apply', { applyToken: signClaims({ ...legacy, assignments }) })).status, 201);
    });

    await t.test('ambiguous and unscheduled background steps do not prove a date shortage', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goalStep.createMany({ data: [
        { goalId: goal.id, text: 'Ambiguous monthly step', createdAt: date(-15), repeat: 'monthly' },
        { goalId: goal.id, text: 'Unscheduled step', createdAt: date(-15) },
      ] });
      const before = calls.length;
      replies = [[civil(0), civil(1)], [civil(3), civil(4)]];
      const response = await api('POST', recovery + '/plans', {
        selectedStepIds: [step.id],
        availability: { unavailableWeekdays: [], unavailableDates: [], workload: { status: 'UNRESTRICTED' } },
      });
      assert.equal(response.status, 200);
      assert.equal(response.data.outcome, 'INSUFFICIENT_INFORMATION');
      assert.deepEqual(response.data.ruleReasons, ['ambiguous_schedule']);
      assert.equal(response.data.dateShortfalls, undefined);
      assert.deepEqual(response.data.candidates, []);
      assert.ok(response.data.diagnostics[1].notEvaluated.includes('SCHEDULE_KNOWN'));
      assert.equal(calls.length, before + 2);
    });

    await t.test('mixed schedules support selective planning and preserve background work and prior moves', async () => {
      const { goal, step: weekly, recovery, path } = await fixture();
      const baseStep = { goalId: goal.id, createdAt: date(-12) };
      const daily = await prisma.goalStep.create({ data: { ...baseStep, text: 'Daily', repeat: 'daily', durationMinutes: 15 } });
      const monthly = await prisma.goalStep.create({ data: {
        ...baseStep, text: 'Monthly', repeat: 'monthly', repeatDay: date(-3).getUTCDate(), durationMinutes: 10,
      } });
      const custom = await prisma.goalStep.create({ data: {
        ...baseStep, text: 'Custom', repeat: 'custom', customDates: [civil(-4), civil(0), civil(1)], durationMinutes: 30,
      } });
      await prisma.goalStepCompletion.create({ data: { stepId: daily.id, date: date(-1) } });
      const initial = (await api('GET', recovery + '/context')).data;
      const initialProgress = (await api('GET', path)).data.goal.progressPct;
      const limits = { availability: { unavailableWeekdays: [], unavailableDates: [civil(3)], workload: { status: 'LIMITED', minutes: 60 } } };
      const plans = (selectedStepIds?: string[]) => api('POST', recovery + '/plans', { ...limits, selectedStepIds });
      for (const invalid of [[], [weekly.id, weekly.id], [''], ['missing-step'], [otherGoal.step.id], [weekly.id, otherGoal.step.id]]) {
        assert.equal((await plans(invalid)).status, 400);
      }
      assert.equal((await api('POST', recovery + '/plans', { ...limits, selectedStepIds: [null] })).status, 400);
      const priorCalls = calls.length;
      for (const ids of [undefined, [daily.id, weekly.id]]) {
        const all = await plans(ids);
        assert.equal(all.status, 200);
        assert.equal(all.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
        assert.ok(all.data.ruleReasons.includes('step_exceeds_available_days'));
        const dailyMisses = initial.eligible.filter((row: { stepId: string }) => row.stepId === daily.id).length;
        assert.deepEqual(all.data.dateShortfalls, [{ stepId: daily.id, requiredDates: dailyMisses, availableDates: 0 }]);
        assert.equal(all.data.candidates[0].moves.length, ids ? 2 : 4);
        assert.ok(all.data.candidates.every(candidate => candidate.moves.every(row => row.stepId !== daily.id)));
      }
      assert.equal(calls.length, priorCalls);

      replies = [[civil(4), civil(4)], [civil(3), civil(5)]];
      const weeklyOnly = (await plans([weekly.id])).data;
      assert.equal(weeklyOnly.dateShortfalls, undefined);
      assert.deepEqual(weeklyOnly.eligible, initial.eligible);
      assert.deepEqual(weeklyOnly.selected, initial.eligible.filter((row: { stepId: string }) => row.stepId === weekly.id));
      const weeklyPlan = weeklyOnly.candidates[0];
      assert.deepEqual(weeklyPlan.moves.map((row: { recoveryDate: string }) => row.recoveryDate), [civil(4), civil(5)]);
      assert.ok(weeklyOnly.diagnostics[1].violationCodes.includes('SAME_STEP_DATE_OCCUPIED'));
      assert.ok(weeklyOnly.diagnostics[2].violationCodes.includes('UNAVAILABLE_DATE'));
      const [encoded, mac] = weeklyPlan.applyToken.split('.');
      const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      assert.deepEqual(claims.selectedStepIds, [weekly.id]);
      const editedScope = Buffer.from(JSON.stringify({ ...claims, selectedStepIds: [daily.id] })).toString('base64url');
      assert.equal((await api('POST', recovery + '/apply', { applyToken: editedScope + '.' + mac })).status, 400);

      const multiple = (await plans([custom.id, monthly.id])).data;
      assert.equal(multiple.selected.length, 2);
      assert.deepEqual(new Set(multiple.candidates[0].moves.map((row: { stepId: string }) => row.stepId)), new Set([monthly.id, custom.id]));
      assert.equal((await api('POST', recovery + '/apply', { applyToken: weeklyPlan.applyToken })).status, 201);
      assert.equal((await api('POST', recovery + '/apply', { applyToken: multiple.candidates[0].applyToken })).status, 409);
      const regenerated = (await plans([monthly.id, custom.id])).data;
      assert.equal((await api('POST', recovery + '/apply', { applyToken: regenerated.candidates[0].applyToken })).status, 201);
      const current = (await api('GET', recovery + '/context')).data;
      assert.equal(current.moves.length, 4);
      assert.deepEqual(current.eligible, initial.eligible.filter((row: { stepId: string }) => row.stepId === daily.id));
      assert.equal((await api('GET', path)).data.goal.progressPct, initialProgress);
      for (const step of [weekly, daily, monthly, custom]) {
        assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: step.id } }), step);
      }
      assert.equal(await prisma.goalStepCompletion.count({ where: { stepId: daily.id, date: date(-1) } }), 1);
    });

    await t.test('scopes of 48, 49, 99 and 100 round-trip without truncation and 101 is rejected', async () => {
      const { goal, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(365) } });
      await prisma.goalStep.deleteMany({ where: { goalId: goal.id } });
      const steps = await prisma.goalStep.createManyAndReturn({ data: Array.from({ length: 101 }, (_, index) => ({
        goalId: goal.id, text: 'Capacity fixture ' + index, createdAt: date(-3), dueAt: date(-2), durationMinutes: 5,
      })) });
      await prisma.goalStep.createMany({ data: Array.from({ length: 20 }, (_, index) => ({
        goalId: goal.id, text: 'Background work ' + index, createdAt: date(0), repeat: 'daily', durationMinutes: 5,
      })) });
      const context = (await api('GET', recovery + '/context')).data;
      assert.equal(context.eligible.length, 101);
      assert.equal(context.canPlan, true);
      const limits = { availability: {
        unavailableWeekdays: [], unavailableDates: Array.from({ length: 366 }, (_, index) => civil(-index - 1)),
        workload: { status: 'LIMITED', minutes: 600 },
      } };
      const before = calls.length;
      for (const selectedStepIds of [undefined, steps.map(step => step.id)]) {
        const over = await api('POST', recovery + '/plans', { ...limits, selectedStepIds });
        assert.equal(over.status, 409);
        assert.match(over.data.error, /101 misses.*100 misses/);
      }
      assert.equal(calls.length, before);
      for (const count of [48, 49, 99, 100]) {
        replies = [Array(count).fill(civil(2)), Array(count).fill(civil(3))];
        const budgetStart = budgets.length;
        const response = await api('POST', recovery + '/plans', { ...limits, selectedStepIds: steps.slice(0, count).map(step => step.id) });
        assert.equal(response.status, 200);
        assert.equal(response.data.outcome, 'VERIFIED_WINDOW_RECOVERY');
        assert.equal(response.data.selected.length, count);
        assert.deepEqual(budgets.slice(budgetStart), Array(2).fill(count <= 48 ? 2000 : 8192));
        for (const candidate of response.data.candidates) assert.equal(candidate.moves.length, count);
        const direct = response.data.candidates.find((candidate: { source: string }) => candidate.source === 'B');
        assert.equal(direct.moves.length, count);
        if (count === 100) {
          const claims = JSON.parse(Buffer.from(direct.applyToken.split('.')[0], 'base64url').toString('utf8'));
          assert.equal(claims.moves.length, 100);
          const assignments = claims.moves.map((row: { recoveryDate: string }, index: number) => ({ itemId: 'R' + (index + 1), recoveryDate: row.recoveryDate }));
          const compactReply = JSON.stringify({ feasibility: 'FEASIBLE', assignments });
          assert.ok(Buffer.byteLength(compactReply) < 5000 && Buffer.byteLength(compactReply) < budgets.at(-1)!);
          const applied = await api('POST', recovery + '/apply', { applyToken: direct.applyToken });
          assert.equal(applied.status, 201);
          assert.equal(applied.data.moves.length, 100);
          assert.deepEqual(applied.data.context.eligible.map((item: { stepId: string }) => item.stepId), [steps[100].id]);
        }
      }
    });

    await t.test('partial apply preserves the exact remaining misses, prior moves, progress and rewards', async () => {
      const { goal, step, recovery, path } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(4) } });
      const original = await prisma.goalStep.update({ where: { id: step.id }, data: {
        repeat: 'custom', repeatDay: null, customDates: [-4, -3, -2, -1, 3].map(civil),
      } });
      await prisma.goalRecoveryMove.create({ data: { goalId: goal.id, stepId: step.id, missedDate: date(-4), recoveryDate: date(4) } });
      const background = await prisma.goalStep.create({ data: {
        goalId: goal.id, createdAt: date(0), text: 'Background', repeat: 'daily', durationMinutes: 5,
      } });
      const baseline = (await api('GET', path)).data.goal.progressPct;
      const rewards = () => prisma.user.findUniqueOrThrow({ where: { id: owner.id }, select: { xp: true, goalStreakDays: true } });
      const before = await rewards();
      const beforeCalls = calls.length;
      const response = await api('POST', recovery + '/plans', { selectedStepIds: [step.id], availability: {
        unavailableDates: [civil(1)], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 30 },
      } });
      assert.equal(response.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
      assert.equal(response.data.selected.length, 3);
      assert.equal(response.data.fullRecoveryInfeasible, true);
      assert.equal(calls.length, beforeCalls);
      const candidate = response.data.candidates[0];
      assert.deepEqual(candidate.moves, [
        { stepId: step.id, missedDate: civil(-3), recoveryDate: civil(0) },
        { stepId: step.id, missedDate: civil(-2), recoveryDate: civil(2) },
      ]);
      assert.equal(response.data.recommendedCandidateId, candidate.id);
      assert.equal(candidate.verification.verifiedCoverage.covered, 2);
      assert.equal(candidate.quality.minRemainingMinutes, 0);
      const [encoded, signature] = candidate.applyToken.split('.');
      const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      const changed = Buffer.from(JSON.stringify({ ...claims, moves: claims.moves.slice(0, 1) })).toString('base64url');
      assert.equal((await api('POST', recovery + '/apply', { applyToken: changed + '.' + signature })).status, 400);
      for (const invalid of [
        { ...claims, requestedScopeHash: '0'.repeat(64) },
        { ...claims, moves: [claims.moves[0], claims.moves[0]] },
        { ...claims, moves: [{ ...claims.moves[0], stepId: background.id }] },
        { ...claims, moves: [{ ...claims.moves[0], recoveryDate: civil(1) }] },
        { ...claims, moves: [{ ...claims.moves[0], recoveryDate: civil(4) }] },
      ]) assert.equal((await api('POST', recovery + '/apply', { applyToken: signClaims(invalid) })).status, 409);
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 1);
      const applied = await api('POST', recovery + '/apply', { applyToken: candidate.applyToken });
      assert.equal(applied.status, 201);
      assert.deepEqual(applied.data.moves, candidate.moves);
      assert.deepEqual(applied.data.context.eligible, [{ stepId: step.id, missedDate: civil(-1) }]);
      assert.equal(applied.data.context.moves.length, 3);
      assert.equal((await api('POST', recovery + '/apply', { applyToken: candidate.applyToken })).status, 409);
      assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: step.id } }), original);
      assert.equal((await api('GET', path)).data.goal.progressPct, baseline);
      assert.equal((await api('POST', path + '/steps/' + step.id + '/completion', { date: date(0), done: true })).status, 200);
      const progressed = (await api('GET', path)).data.goal;
      assert.ok(progressed.progressPct > baseline);
      assert.equal(progressed.completed, false);
      assert.deepEqual(await rewards(), before);
    });

    await t.test('an untouched overloaded date allows T06 partial and selective full recovery, but cannot host either plan', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(2) } });
      const practice = await prisma.goalStep.update({ where: { id: step.id }, data: {
        repeat: 'custom', repeatDay: null, customDates: [-3, -2].map(civil), durationMinutes: 20,
      } });
      const background = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Existing workload', createdAt: date(-4), repeat: 'custom',
        customDates: [-4, -1, 0].map(civil), durationMinutes: 35,
      } });
      const completed = await prisma.goalStepCompletion.create({ data: { stepId: background.id, date: date(-4) } });
      const availability = { unavailableDates: [], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 20 } };
      const before = calls.length;
      const partial = await api('POST', recovery + '/plans', { availability, selectedStepIds: [step.id, background.id] });
      assert.equal(partial.status, 200);
      assert.equal(partial.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
      assert.equal(partial.data.fullRecoveryInfeasible, true);
      assert.deepEqual(partial.data.ruleReasons, ['duration_exceeds_daily_limit']);
      assert.equal(calls.length, before);
      const expected = [
        { stepId: step.id, missedDate: civil(-3), recoveryDate: civil(1) },
        { stepId: step.id, missedDate: civil(-2), recoveryDate: civil(2) },
      ];
      const plan = partial.data.candidates[0];
      assert.equal(partial.data.selected.length, 3);
      assert.deepEqual(plan.moves, expected);
      assert.equal(plan.verification.dateVerdict, 'PASS');
      assert.equal(plan.quality.minRemainingMinutes, 0);

      replies = [[civil(0), civil(2)], [civil(0), civil(2)]];
      const full = await api('POST', recovery + '/plans', { availability, selectedStepIds: [step.id] });
      assert.equal(full.status, 200);
      assert.equal(full.data.outcome, 'VERIFIED_WINDOW_RECOVERY');
      assert.equal(full.data.selected.length, 2);
      assert.deepEqual(full.data.candidates.map(item => item.moves), [expected]);
      assert.equal(full.data.candidates[0].quality.minRemainingMinutes, 0);
      for (const diagnostic of full.data.diagnostics.slice(1)) {
        assert.equal(diagnostic.verdict, 'FAIL');
        assert.ok(diagnostic.violationCodes.includes('WORKLOAD_EXCEEDED'));
      }
      const prompt = JSON.parse(prompts[before]);
      assert.match(prompt.instruction, /only to dates receiving recovery assignments/);
      assert.deepEqual(prompt.schedulingContext.candidateDates, [1, 2].map(day => ({ date: civil(day), remainingMinutes: 20 })));

      const claims = JSON.parse(Buffer.from(plan.applyToken.split('.')[0], 'base64url').toString('utf8'));
      assert.equal(claims.version, 3);
      const overloaded = { ...claims, moves: [{ ...expected[0], recoveryDate: civil(0) }, expected[1]] };
      for (const invalid of [{ ...claims, version: 2 }, overloaded]) {
        assert.equal((await api('POST', recovery + '/apply', { applyToken: signClaims(invalid) })).status, 409);
      }
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 0);
      const applied = await api('POST', recovery + '/apply', { applyToken: plan.applyToken });
      assert.equal(applied.status, 201);
      assert.deepEqual(applied.data.moves, expected);
      assert.deepEqual(applied.data.context.eligible, [{ stepId: background.id, missedDate: civil(-1) }]);
      assert.ok(applied.data.context.snapshot.occurrences.some(row =>
        row.stepId === background.id && row.date === civil(0) && row.status === 'TODO'));
      assert.equal((await api('POST', recovery + '/apply', { applyToken: full.data.candidates[0].applyToken })).status, 409);
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 2);
      assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: step.id } }), practice);
      assert.deepEqual(await prisma.goalStep.findUnique({ where: { id: background.id } }), background);
      assert.deepEqual(await prisma.goalStepCompletion.findMany({ where: { stepId: background.id } }), [completed]);
    });

    await t.test('unknown background duration only prevents verification on a touched date; proven overload blocks the last date', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(1) } });
      await prisma.goalStep.update({ where: { id: step.id }, data: {
        repeat: 'custom', repeatDay: null, customDates: [civil(-1)], durationMinutes: 20,
      } });
      const background = await prisma.goalStep.create({ data: {
        goalId: goal.id, text: 'Unknown background', createdAt: date(-1), dueAt: date(0),
      } });
      const generate = (unavailableDates: string[] = []) => api('POST', recovery + '/plans', {
        selectedStepIds: [step.id], availability: { unavailableDates, unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 25 } },
      });
      const full = await generate();
      assert.equal(full.status, 200);
      assert.equal(full.data.outcome, 'VERIFIED_WINDOW_RECOVERY');
      assert.equal(full.data.candidates[0].moves[0].recoveryDate, civil(1));
      assert.equal(full.data.candidates[0].quality.minRemainingMinutes, 5);
      replies = [[civil(0)], [civil(0)]];
      const unknown = await generate([civil(1)]);
      assert.equal(unknown.data.outcome, 'INSUFFICIENT_INFORMATION');
      assert.deepEqual(unknown.data.ruleReasons, ['unknown_existing_workload']);
      assert.deepEqual(unknown.data.candidates, []);
      assert.ok(unknown.data.diagnostics.some(row => row.verdict === 'UNKNOWN' && row.notEvaluated.includes('WORKLOAD')));
      assert.ok(unknown.data.provisional.every(item => !item.applyToken));
      const claims = JSON.parse(Buffer.from(full.data.candidates[0].applyToken.split('.')[0], 'base64url').toString('utf8'));
      const unsafe = { ...claims, moves: [{ ...claims.moves[0], recoveryDate: civil(0) }] };
      assert.equal((await api('POST', recovery + '/apply', { applyToken: signClaims(unsafe) })).status, 409);
      await prisma.goalStep.update({ where: { id: background.id }, data: { durationMinutes: 35 } });
      const before = calls.length;
      const infeasible = await generate([civil(1)]);
      assert.equal(infeasible.data.outcome, 'INFEASIBLE');
      assert.ok(infeasible.data.ruleReasons.includes('workload_capacity'));
      assert.deepEqual(infeasible.data.candidates, []);
      assert.equal(calls.length, before);
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 0);
    });

    await t.test('partial recommendations prioritize coverage, then use the existing quality metrics', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(0) } });
      await prisma.goalStep.delete({ where: { id: step.id } });
      const steps = await prisma.goalStep.createManyAndReturn({ data: [
        { goalId: goal.id, createdAt: date(-4), text: 'Old long activity', dueAt: date(-3), durationMinutes: 20 },
        { goalId: goal.id, createdAt: date(-4), text: 'Short activity', dueAt: date(-2), durationMinutes: 10 },
        { goalId: goal.id, createdAt: date(-4), text: 'Another short activity', dueAt: date(-1), durationMinutes: 10 },
      ] });
      const before = calls.length;
      const sameCoverage = await api('POST', recovery + '/plans', {
        selectedStepIds: steps.slice(0, 2).map(row => row.id), dailyWorkloadLimitMinutes: 25,
      });
      assert.equal(sameCoverage.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
      assert.deepEqual(sameCoverage.data.candidates.map(item => item.quality.minRemainingMinutes), [15, 5]);
      assert.equal(sameCoverage.data.recommendedCandidateId, sameCoverage.data.candidates[0].id);
      const differentCoverage = await api('POST', recovery + '/plans', { dailyWorkloadLimitMinutes: 25 });
      assert.equal(differentCoverage.data.outcome, 'VERIFIED_PARTIAL_WINDOW_RECOVERY');
      assert.equal(differentCoverage.data.candidates[0].moves.length, 2);
      assert.equal(differentCoverage.data.recommendedCandidateId, differentCoverage.data.candidates[0].id);
      assert.equal(calls.length, before);
    });

    await t.test('partial search never relaxes unknown durations or turns a probe budget into proof', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(1) } });
      const background = await prisma.goalStep.create({ data: {
        goalId: goal.id, createdAt: date(0), text: 'Unknown background', repeat: 'daily',
      } });
      const body = { selectedStepIds: [step.id], availability: {
        unavailableDates: [civil(1)], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 45 },
      } };
      const before = calls.length;
      for (const unknown of ['background', 'selected']) {
        if (unknown === 'selected') {
          await prisma.goalStep.update({ where: { id: background.id }, data: { durationMinutes: 5 } });
          await prisma.goalStep.update({ where: { id: step.id }, data: { durationMinutes: null } });
        }
        const result = await api('POST', recovery + '/plans', body);
        assert.equal(result.data.outcome, 'SEARCH_FAILED');
        assert.equal(result.data.fullRecoveryInfeasible, true);
        assert.deepEqual(result.data.candidates, []);
        assert.deepEqual(result.data.partialSearch.excluded, []);
      }
      const bulk = await fixture();
      const costly = await prisma.goalStep.createManyAndReturn({ data: Array.from({ length: 20 }, (_, index) => ({
        goalId: bulk.goal.id, text: 'Long activity ' + index, createdAt: date(-3), dueAt: date(-2), durationMinutes: 60,
      })) });
      const submit = (count: number) => api('POST', bulk.recovery + '/plans', {
        selectedStepIds: costly.slice(0, count).map(row => row.id), dailyWorkloadLimitMinutes: 45,
      });
      const bounded = await submit(20);
      assert.equal(bounded.data.outcome, 'SEARCH_FAILED');
      assert.equal(bounded.data.fullRecoveryInfeasible, true);
      assert.equal(bounded.data.partialSearch.probes, 16);
      assert.ok(bounded.data.partialSearch.searchNodes <= 2048);
      const zero = await submit(2);
      assert.equal(zero.data.outcome, 'INFEASIBLE');
      assert.equal(zero.data.partialSearch.excluded.length, 2);
      assert.equal(calls.length, before);
    });

    await t.test('unknown workload and provider failure remain separate from infeasibility', async () => {
      const { step, recovery } = await fixture();
      await prisma.goalStep.update({ where: { id: step.id }, data: { durationMinutes: null } });
      providerUnavailable = true;
      try {
        const response = await api('POST', recovery + '/plans', { selectedStepIds: [step.id], dailyWorkloadLimitMinutes: 40 });
        assert.equal(response.status, 200);
        assert.equal(response.data.outcome, 'INSUFFICIENT_INFORMATION');
        assert.ok(response.data.ruleReasons.includes('missing_activity_duration'));
        assert.equal(response.data.diagnostics[1].status, 'provider_error');
        assert.deepEqual(response.data.candidates, []);
      } finally {
        providerUnavailable = false;
      }
    });

    await t.test('bounded search exhaustion is distinct from a proof or provider failure', async () => {
      const { goal, step, recovery } = await fixture();
      await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(5) } });
      await prisma.goalStep.delete({ where: { id: step.id } });
      const steps = await prisma.goalStep.createManyAndReturn({ data: Array.from({ length: 10 }, (_, index) => ({
        goalId: goal.id, text: 'Packing fixture ' + index, createdAt: date(-3), dueAt: date(-2), durationMinutes: 6,
      })) });
      providerUnavailable = true;
      try {
        const response = await api('POST', recovery + '/plans', {
          selectedStepIds: steps.map(row => row.id), dailyWorkloadLimitMinutes: 10,
        });
        assert.equal(response.status, 200);
        assert.equal(response.data.outcome, 'SEARCH_FAILED');
        assert.deepEqual(response.data.ruleReasons, ['search_node_limit']);
        assert.equal(response.data.diagnostics[1].status, 'provider_error');
        assert.deepEqual(response.data.candidates, []);
      } finally {
        providerUnavailable = false;
      }
    });

    const rollback = await fixture();
    const rollbackToken = (await api('POST', rollback.recovery + '/plans', { dailyWorkloadLimitMinutes: 45 })).data.candidates[0].applyToken;
    await prisma.$executeRawUnsafe(`CREATE FUNCTION recovery_test_block() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW."missedDate" = DATE '${civil(-5)}' THEN RAISE EXCEPTION 'rollback probe'; END IF; RETURN NEW; END $$`);
    await prisma.$executeRawUnsafe('CREATE TRIGGER recovery_test_block BEFORE INSERT ON "GoalRecoveryMove" FOR EACH ROW EXECUTE FUNCTION recovery_test_block()');
    try {
      assert.equal((await api('POST', rollback.recovery + '/apply', { applyToken: rollbackToken })).status, 500);
      assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: rollback.goal.id } }), 0);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER recovery_test_block ON "GoalRecoveryMove"');
      await prisma.$executeRawUnsafe('DROP FUNCTION recovery_test_block()');
    }
    await prisma.goal.update({ where: { id: incomplete.goal.id }, data: { deletedAt: new Date() } });
    assert.equal((await api('GET', incomplete.recovery + '/context')).status, 404);
  } finally {
    globalThis.fetch = realFetch;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, other.id] } } });
    await prisma.$disconnect();
  }
});
