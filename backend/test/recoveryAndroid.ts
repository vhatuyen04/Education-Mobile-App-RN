import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { Server } from 'node:http';
import {
  backendPort, fixtureAccount, fixtureGoalTitle, guardFixtureEnvironment, scenarios, seedFixtures,
  type fixtureDates,
} from './recoveryAndroidFixtures.js';

type Dates = ReturnType<typeof fixtureDates>;
type Move = { stepId: string; missedDate: string; recoveryDate: string };
const allowedCommands = ['seed', 'reset', 'serve', 'validate'];

function installFixtureInference(dates: Dates) {
  const realFetch = globalThis.fetch;
  let t10Calls = 0;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === '127.0.0.1') return realFetch(input, init);
    if (url.href !== 'https://api.openai.com/v1/chat/completions') throw new Error('External requests are disabled in acceptance mode.');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'android-acceptance-local');
    const context = JSON.parse(body.messages[1].content);
    const required = context.schedulingContext.required;
    const isT10 = context.deadline === dates.civil(8) && context.steps.length === 1 &&
      context.steps[0].durationMinutes === 37 &&
      JSON.stringify(required.map((row: { missedDate: string }) => row.missedDate)) === JSON.stringify([-5, -3, -1].map(dates.civil));
    let assignments: Array<{ itemId: string; recoveryDate: string }> = [];
    if (isT10) {
      t10Calls++;
      const start = body.messages.length > 2 ? 6 : 3;
      assignments = required.map((row: { itemId: string }, index: number) => ({
        itemId: row.itemId, recoveryDate: dates.civil(start + index),
      }));
    }
    return Response.json({ choices: [{ message: {
      content: JSON.stringify({ feasibility: isT10 ? 'FEASIBLE' : 'NOT_EVALUABLE', assignments }),
    } }] });
  };
  return { getT10Calls: () => t10Calls, restore: () => { globalThis.fetch = realFetch; } };
}

async function listen(port: number) {
  const { createServer } = await import('../src/serverFactory.js');
  const server = createServer().app.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function verifyFixtures(server: Server, dates: Dates, getT10Calls: () => number) {
  const { prisma } = await import('../src/utils/prisma.js');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/auth`;
  let accessToken = '';
  async function request(method: string, path: string, body?: unknown, status = 200) {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(accessToken && { Authorization: 'Bearer ' + accessToken }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${data.error ?? response.status}`);
    return data;
  }
  const login = await request('POST', '/login', { email: fixtureAccount.email, password: fixtureAccount.password });
  assert.equal(login.user.id, fixtureAccount.id);
  accessToken = login.accessToken;
  const goals = await prisma.goal.findMany({ where: { userId: fixtureAccount.id }, include: { steps: { orderBy: { order: 'asc' } } } });
  assert.equal(goals.length, scenarios.length);
  const rewardState = () => prisma.user.findUniqueOrThrow({
    where: { id: fixtureAccount.id }, select: { xp: true, goalStreakDays: true, academyScore: true },
  });
  const key = ({ stepId, missedDate }: Pick<Move, 'stepId' | 'missedDate'>) => stepId + '@' + missedDate;

  for (const scenario of scenarios) {
    const goal = goals.find(row => row.title === fixtureGoalTitle(scenario))!;
    const path = '/goals/' + goal.id;
    const selectedIds = (names: string[]) => names.map(name => goal.steps.find(step => step.text === name)!.id);
    const context = await request('GET', path + '/recovery/context');
    assert.equal(context.snapshot.asOf, dates.asOf);
    assert.equal(context.canPlan, scenario.runs.length > 0);
    assert.deepEqual((context.eligible as Move[]).map(key).sort(), scenario.steps.flatMap(step =>
      step.missed.map(offset => key({ stepId: selectedIds([step.name])[0], missedDate: dates.civil(offset) }))).sort());
    if (scenario.id === 'T14') {
      assert.equal(context.eligible.length, 114);
      await request('POST', path + '/recovery/plans', {}, 409);
    }
    if (scenario.id === 'T15') {
      assert.equal((await request('GET', path)).goal.progressPct, 50);
      const ordinary = await request('POST', path + '/recovery/plans', {});
      assert.equal(ordinary.outcome, 'NO_ELIGIBLE_MISSES');
      assert.deepEqual(ordinary.candidates, []);
      await request('POST', path + '/steps/' + goal.steps[1].id + '/completion', { date: dates.date(0), done: true });
      assert.equal((await request('GET', path)).goal.progressPct, 100);
    }
    for (const run of scenario.runs) {
      const limits = { ...(run.selected && { selectedStepIds: selectedIds(run.selected) }), availability: {
        unavailableDates: (run.blocked ?? []).map(dates.civil),
        unavailableWeekdays: (run.blockedWeekdays ?? []).map(dates.weekday),
        workload: run.cap === undefined ? { status: 'UNRESTRICTED' } : { status: 'LIMITED', minutes: run.cap },
      } };
      const plans = await request('POST', path + '/recovery/plans', limits);
      assert.equal(plans.outcome, run.outcome, scenario.id + ' ' + JSON.stringify(plans.ruleReasons));
      if (!run.targets) {
        assert.deepEqual(plans.candidates, []);
        console.log(`${scenario.id} ${plans.outcome} · ${plans.selected.length} requested`);
        continue;
      }
      const recommended = plans.candidates.find((row: { id: string }) => row.id === plans.recommendedCandidateId);
      assert(recommended, scenario.id + ' has no recommendation');
      assert.equal(recommended.verification.dateVerdict, 'PASS');
      const expected = Object.entries(run.targets).flatMap(([name, offsets]) =>
        offsets.map(offset => selectedIds([name])[0] + '@' + dates.civil(offset))).sort();
      const targetKeys = (moves: Move[]) => moves.map(move => move.stepId + '@' + move.recoveryDate).sort();
      assert.deepEqual(targetKeys(recommended.moves), expected, scenario.id + ' recommended targets');
      console.log(`${scenario.id} ${plans.outcome} · ${recommended.moves.length}/${plans.selected.length}`);
      let candidate = recommended;
      if (run.alternatives) {
        assert.equal(plans.candidates.length, run.alternatives);
        assert.equal(getT10Calls(), 2);
        const bySource = new Map<string, number[]>([['A', [0, 1, 2]], ['B', [3, 4, 5]], ['C', [6, 7, 8]]]);
        for (const item of plans.candidates) {
          assert.equal(item.verification.dateVerdict, 'PASS');
          assert.deepEqual(item.moves.map((move: Move) => move.recoveryDate), bySource.get(item.source)!.map(dates.civil));
        }
        candidate = plans.candidates.find((item: { source: string }) => item.source === 'B');
      }
      if (!run.apply) continue;
      const priorRewards = await rewardState();
      const priorProgress = (await request('GET', path)).goal.progressPct;
      const prior = await request('GET', path + '/recovery/context');
      const applied = await request('POST', path + '/recovery/apply', { applyToken: candidate.applyToken }, 201);
      assert.deepEqual(applied.moves, candidate.moves);
      const moved = new Set((applied.moves as Move[]).map(key));
      assert.deepEqual((applied.context.eligible as Move[]).map(key).sort(),
        (prior.eligible as Move[]).map(key).filter(item => !moved.has(item)).sort());
      assert.equal(applied.context.moves.length, prior.moves.length + applied.moves.length);
      assert.deepEqual(applied.context.moves.filter((item: Move) => !moved.has(key(item))), prior.moves);
      assert.equal((await request('GET', path)).goal.progressPct, priorProgress);
      assert.deepEqual(await rewardState(), priorRewards);
      await request('POST', path + '/recovery/apply', { applyToken: candidate.applyToken }, 409);
      if (scenario.id === 'T13') {
        const remaining = await request('POST', path + '/recovery/plans', limits);
        assert.equal(remaining.outcome, 'INFEASIBLE');
        assert.equal(remaining.selected.length, 1);
        assert.deepEqual(remaining.candidates, []);
      }
      if (scenario.id === 'T11' || scenario.id === 'T12') {
        const today = (applied.moves as Move[]).find(move => move.recoveryDate === dates.asOf)!;
        const dashboard = await request('GET', '/dashboard');
        assert(dashboard.todaySteps.some((row: { id: string; recoveryToday: boolean }) => row.id === today.stepId && row.recoveryToday));
        const stepPath = path + '/steps/' + today.stepId;
        await request('POST', stepPath + '/completion', { date: dates.date(0), done: true });
        const detail = await request('GET', path);
        assert.equal(detail.goal.progressPct, scenario.id === 'T12' ? 100 : 40);
        assert.equal(detail.goal.completed, false);
        assert.deepEqual(await rewardState(), priorRewards);
        if (scenario.id === 'T12') {
          const completed = await request('PUT', path, { completed: true });
          assert.deepEqual(completed.rewardsApplied, { xp: 37, points: 0 });
          const expectedRewards = { ...priorRewards, xp: priorRewards.xp + 37, goalStreakDays: priorRewards.goalStreakDays + 1 };
          assert.deepEqual(await rewardState(), expectedRewards);
          await request('PUT', path, { completed: true }, 409);
          assert.deepEqual(await rewardState(), expectedRewards);
        }
      }
    }
    console.log(`${scenario.id} PASS`);
  }
}

async function main() {
  const command = process.argv[2] ?? '';
  if (!allowedCommands.includes(command)) throw new Error('Usage: tsx test/recoveryAndroid.ts seed|reset|serve|validate');
  guardFixtureEnvironment();
  const { prisma } = await import('../src/utils/prisma.js');
  try {
    const dates = await seedFixtures(command === 'reset' || command === 'validate');
    console.log(`TDK recovery fixtures · D = ${dates.asOf} (Europe/Budapest)`);
    for (const offset of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      console.log(`D+${offset} ${dates.civil(offset)} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dates.weekday(offset)]}`);
    }
    if (command === 'seed' || command === 'reset') return;
    const inference = installFixtureInference(dates);
    let server: Server | undefined;
    try {
      server = await listen(command === 'serve' ? backendPort : 0);
      if (command === 'serve') {
        console.log(`Acceptance backend listening on 127.0.0.1:${backendPort}; emulator URL http://10.0.2.2:${backendPort}`);
        process.once('SIGINT', () => server?.close());
        process.once('SIGTERM', () => server?.close());
        await once(server, 'close');
      } else {
        await verifyFixtures(server, dates, inference.getT10Calls);
      }
    } finally {
      if (server?.listening) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
      inference.restore();
      if (command === 'validate') await seedFixtures(true);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
