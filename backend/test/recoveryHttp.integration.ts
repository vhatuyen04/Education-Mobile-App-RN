import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';

test('recovery API preserves obligation identity and applies verified plans under the goal lock', { timeout: 45_000 }, async t => {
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
  let replies: string[][] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === '127.0.0.1') return realFetch(input, init);
    assert.equal(url.href, 'https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    calls.push(body.model);
    assert.equal(body.model, 'mock-recovery-model');
    assert.doesNotMatch(JSON.stringify(body.messages), /private weekly title|private activity|expectedFeasibility/);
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
      planningHorizonDays: 366, repeatedRecoverySupported: false,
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
