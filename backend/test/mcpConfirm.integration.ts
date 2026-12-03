import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import test from 'node:test';
import { once } from 'node:events';
import bcrypt from 'bcrypt';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

test('recovery confirmation stays private, authorised, and atomic', { timeout: 180_000 }, async () => {
  const connection = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
  assert.equal(connection.hostname, '127.0.0.1');
  assert.equal(connection.username, 'smartgoal_mcp_test');
  assert.equal(connection.pathname, '/smartgoal_mcp_402_test');
  assert.equal(connection.port, process.env.SMARTGOAL_ISOLATED_MCP_DB);
  process.env.SCHEDULING_TIMEZONE = 'UTC';
  process.env.MCP_ALLOW_PUBLIC = 'false';
  delete process.env.MCP_PUBLIC_ORIGIN;
  process.env.OPENAI_API_KEY = '';
  process.env.RECOVERY_OPENAI_API_KEY = '';

  const { prisma } = await import('../src/utils/prisma.js');
  const { createServer } = await import('../src/serverFactory.js');
  const { signAccessToken } = await import('../src/auth/tokens.js');
    const { getConfig } = await import('../src/utils/config.js');
    const { issueRecoveryApplication } = await import('../src/routes/recovery.js');
    const { openConfirmationSession, sealConfirmationSession } = await import('../src/mcp/confirmations.js');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('api.openai.com')) throw new Error('Confirmation flow called the recovery model');
    return realFetch(input, init);
  };

  const todayUtc = Date.parse(new Date().toISOString().slice(0, 10));
  const date = (offset: number) => new Date(todayUtc + offset * 86_400_000);
  const stamp = 'mcp-confirm-' + Date.now();
  const password = 'page-password';
  const owner = await prisma.user.create({ data: { email: stamp + '@example.test', passwordHash: await bcrypt.hash(password, 4) } });
  const stranger = await prisma.user.create({ data: { email: stamp + '-other@example.test', passwordHash: await bcrypt.hash('other-password', 4) } });
  const limiter = await prisma.user.create({ data: { email: stamp + '-limit@example.test', passwordHash: 'test' } });
  const mobile = signAccessToken(owner.id, 'USER');
  const strangerMobile = signAccessToken(stranger.id, 'USER');
  const limiterMobile = signAccessToken(limiter.id, 'USER');
  const protectedTitle = 'Confirm <script>alert(1)</script> & "plan"';
  const beforeDemo = await prisma.goal.count({ where: { title: 'Study Mathematics Daily' } });
  const server = createServer().app.listen(0, '0.0.0.0');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;

  async function api(method: string, path: string, body?: unknown, bearer = mobile) {
    const response = await realFetch(base + path, {
      method,
      headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, data: text ? JSON.parse(text) as Record<string, unknown> : {} };
  }

  async function session(token: string) {
    const client = new Client({ name: 'smartgoal-confirm-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), { authProvider: { token: async () => token } });
    await client.connect(transport);
    return client;
  }

  function parsed(result: { content: Array<{ type: string; text?: string }>; isError?: boolean }) {
    const raw = result.content.find(item => item.type === 'text')?.text ?? '';
    return { isError: Boolean(result.isError), raw, body: JSON.parse(raw) as { ok: boolean; data?: Record<string, unknown>; error?: { code: string } } };
  }

  function cookieJar(response: Response, previous = '') {
    const jar = new Map<string, string>();
    for (const part of previous.split('; ').filter(Boolean)) {
      const eq = part.indexOf('=');
      jar.set(part.slice(0, eq), part.slice(eq + 1));
    }
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(';')[0];
      const eq = pair.indexOf('=');
      jar.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
    return [...jar.entries()].map(([name, value]) => name + '=' + value).join('; ');
  }

  function csrfOf(html: string) {
    const match = html.match(/name="csrf" value="([^"]+)"/);
    assert.ok(match, 'confirmation form did not include a CSRF field');
    return match[1];
  }

  async function page(path: string, cookie = '', method = 'GET', form?: Record<string, string>, headers: Record<string, string> = {}) {
    const response = await realFetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(form ? { 'content-type': 'application/x-www-form-urlencoded', origin: 'null', 'sec-fetch-site': 'same-origin' } : {}),
        ...headers,
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    return { status: response.status, headers: response.headers, cookie: cookieJar(response, cookie), html: await response.text(), location: response.headers.get('location') };
  }

  async function weekly(userId: string, title: string) {
    const goal = await prisma.goal.create({ data: { userId, title, createdAt: date(-40), dueAt: date(17) } });
    const step = await prisma.goalStep.create({ data: {
      goalId: goal.id, text: 'Private activity', createdAt: date(-40), repeat: 'weekly', repeatDay: date(2).getUTCDay(), durationMinutes: 25,
    } });
    return { goal, step };
  }

  try {
    const issued = await api('POST', '/auth/me/mcp-tokens', { includeWrite: true });
    assert.equal(issued.status, 201);
    assert.ok((issued.data.scopes as string[]).includes('recovery:write'));
    const readOnly = await api('POST', '/auth/me/mcp-tokens', {});
    assert.equal(readOnly.status, 201);
    assert.equal((readOnly.data.scopes as string[]).includes('recovery:write'), false);
    const writeClient = await session(String(issued.data.token));
    const readClient = await session(String(readOnly.data.token));
    const tools = await writeClient.listTools();
    const prepareTool = tools.tools.find(tool => tool.name === 'prepare_recovery_application') as { _meta?: { ui?: { resourceUri?: string } } } | undefined;
    assert.equal(prepareTool?._meta?.ui?.resourceUri, 'ui://smartgoal/recovery-confirmation');
    const resources = await writeClient.listResources();
    assert.equal(resources.resources[0]?.uri, 'ui://smartgoal/recovery-confirmation');
    assert.equal(resources.resources[0]?.mimeType, 'text/html;profile=mcp-app');
    const card = await writeClient.readResource({ uri: 'ui://smartgoal/recovery-confirmation' });
    const cardText = String(card.contents[0]?.text ?? '');
    assert.match(cardText, /does not apply a recovery plan/);
    assert.equal(cardText.includes('type="password"'), false);
    assert.match(cardText, /ui\/open-link/);
    assert.equal(cardText.includes('applyToken'), false);

    const hidden = await weekly(owner.id, protectedTitle);
    const generated = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: hidden.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    assert.equal(generated.body.data?.outcome, 'VERIFIED_FULL_RECOVERY');
    const moves = (generated.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0]
      .moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    assert.equal(moves.length, 2);

    const denied = parsed(await readClient.callTool({
      name: 'prepare_recovery_application',
      arguments: { goalId: hidden.goal.id, dailyWorkloadLimitMinutes: 60, moves },
    }));
    assert.equal(denied.isError, true);
    assert.equal(denied.body.error?.code, 'INSUFFICIENT_SCOPE');
    const rejected = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application',
      arguments: { goalId: hidden.goal.id, dailyWorkloadLimitMinutes: 60, moves: [moves[0], moves[0]] },
    }));
    assert.equal(rejected.body.data?.prepared, false);
    assert.equal(await prisma.recoveryConfirmation.count({ where: { userId: owner.id } }), 0);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);

    const prepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application',
      arguments: { goalId: hidden.goal.id, dailyWorkloadLimitMinutes: 60, moves: [moves[0]] },
    }));
    assert.equal(prepared.isError, false);
    assert.equal(prepared.body.data?.prepared, true);
    assert.equal(prepared.body.data?.fullRecovery, false);
    assert.equal(prepared.raw.includes('applyToken'), false);
    assert.equal(prepared.raw.includes('applicationToken'), false);
    const confirmationId = String(prepared.body.data?.confirmationId);
    const confirmUrl = String(prepared.body.data?.confirmUrl);
    assert.equal(confirmUrl, base + '/recovery-confirmations/' + confirmationId);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);
    assert.equal(await prisma.goalStepCompletion.count({ where: { stepId: hidden.step.id } }), 0);

    const anonymous = await page('/recovery-confirmations/' + confirmationId);
    assert.equal(anonymous.status, 200);
    assert.equal(anonymous.headers.get('cache-control'), 'no-store');
    assert.equal(anonymous.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(anonymous.headers.get('x-frame-options'), 'DENY');
    assert.equal(anonymous.html.includes(protectedTitle), false);
    assert.equal(anonymous.html.includes('Private activity'), false);
    assert.equal(anonymous.html.includes(moves[0].missedDate), false);
    assert.equal(anonymous.html.includes('<script>alert'), false);
    assert.match(anonymous.html, /Signing in does not apply it/);
    const fake = await page('/recovery-confirmations/clxxxxxxxxxxxxxxxxxxxx');
    assert.equal(fake.html.includes(protectedTitle), false);
    assert.match(fake.html, /Sign in to review a recovery proposal/);
    const unauthenticatedList = await realFetch(base + '/auth/me/recovery-confirmations');
    const unauthenticatedBody = await unauthenticatedList.text();
    assert.equal(unauthenticatedList.status, 401);
    assert.equal(unauthenticatedBody.includes(protectedTitle), false);
    assert.equal(unauthenticatedBody.includes('Private activity'), false);
    const tokenOnApi = await api('GET', '/auth/me/recovery-confirmations', undefined, String(issued.data.token));
    assert.equal(tokenOnApi.status, 401);
    assert.equal(tokenOnApi.text.includes(protectedTitle), false);

    const beforeGet = await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } });
    const getApply = await page('/recovery-confirmations/' + confirmationId + '/apply');
    assert.equal(getApply.status, 404);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), beforeGet);
    const crossSite = await page('/recovery-confirmations/' + confirmationId + '/session', anonymous.cookie, 'POST', {
      csrf: csrfOf(anonymous.html), email: owner.email, password,
    }, { origin: 'null', 'sec-fetch-site': 'cross-site' });
    assert.equal(crossSite.status, 403);
    assert.match(crossSite.html, /configured SmartGoal server/);
    assert.equal(crossSite.html.includes(protectedTitle), false);
    const evilOrigin = await page('/recovery-confirmations/' + confirmationId + '/session', anonymous.cookie, 'POST', {
      csrf: csrfOf(anonymous.html), email: owner.email, password,
    }, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' });
    assert.equal(evilOrigin.status, 403);
    assert.match(evilOrigin.html, /configured SmartGoal server/);
    const bareNull = await page('/recovery-confirmations/' + confirmationId + '/session', anonymous.cookie, 'POST', {
      csrf: csrfOf(anonymous.html), email: owner.email, password,
    }, { origin: 'null', 'sec-fetch-site': '' });
    assert.equal(bareNull.status, 403);
    assert.match(bareNull.html, /configured SmartGoal server/);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), beforeGet);
    const badCsrf = await page('/recovery-confirmations/' + confirmationId + '/apply', anonymous.cookie, 'POST', { csrf: 'not-the-token', confirm: 'yes' });
    assert.equal(badCsrf.status, 403);
    assert.match(badCsrf.html, /confirmation form expired/);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), beforeGet);
    const strangerLogin = await page('/recovery-confirmations/' + confirmationId);
    const strangerPost = await page('/recovery-confirmations/' + confirmationId + '/session', strangerLogin.cookie, 'POST', {
      csrf: csrfOf(strangerLogin.html), email: stranger.email, password: 'other-password',
    });
    assert.equal(strangerPost.status, 303);
    const strangerReview = await page('/recovery-confirmations/' + confirmationId, strangerPost.cookie);
    assert.match(strangerReview.html, /No recovery proposal is available/);
    assert.equal(strangerReview.html.includes(protectedTitle), false);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), beforeGet);

    const rateTarget = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application',
      arguments: { goalId: hidden.goal.id, dailyWorkloadLimitMinutes: 60, moves: [moves[1]] },
    }));
    const rateId = String(rateTarget.body.data?.confirmationId);
    let ratePage = await page('/recovery-confirmations/' + rateId);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      ratePage = await page('/recovery-confirmations/' + rateId + '/session', ratePage.cookie, 'POST', {
        csrf: csrfOf(ratePage.html), email: owner.email, password: 'wrong-password',
      });
      assert.equal(ratePage.status, 401);
      assert.equal(ratePage.html.includes(protectedTitle), false);
      assert.match(ratePage.html, /Sign-in failed/);
    }
    const blocked = await page('/recovery-confirmations/' + rateId + '/session', ratePage.cookie, 'POST', {
      csrf: csrfOf(ratePage.html), email: owner.email, password,
    });
    assert.equal(blocked.status, 429);
    assert.match(blocked.html, /Too many attempts/);
    assert.equal(blocked.html.includes(protectedTitle), false);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);

    const lan = Object.values(os.networkInterfaces()).flatMap(entries => entries ?? []).find(entry => String(entry.family) === 'IPv4' && !entry.internal);
    assert.ok(lan, 'A non-loopback IPv4 address is required');
    const remotePage = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = http.request('http://' + lan.address + ':' + address.port + '/recovery-confirmations/' + confirmationId, response => {
        const chunks: Buffer[] = [];
        response.on('data', chunk => chunks.push(Buffer.from(chunk)));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(remotePage.status, 403);
    assert.equal(remotePage.body.includes(protectedTitle), false);

    let review = await page('/recovery-confirmations/' + confirmationId);
    const signedIn = await page('/recovery-confirmations/' + confirmationId + '/session', review.cookie, 'POST', {
      csrf: csrfOf(review.html), email: owner.email, password,
    });
    assert.equal(signedIn.status, 303);
    const sessionCookie = signedIn.headers.get('set-cookie') ?? '';
    assert.match(sessionCookie, /HttpOnly/i);
    assert.match(sessionCookie, /SameSite=Lax/i);
    assert.match(sessionCookie, /Max-Age=604800/);
    assert.equal(/;\s*Secure/i.test(sessionCookie), false);
    assert.equal(signedIn.html.includes('sg_confirm'), false);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);
    const second = await weekly(owner.id, stamp + ' second proposal');
    const secondPlan = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: second.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const secondMoves = (secondPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0]
      .moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const secondPrepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: second.goal.id, dailyWorkloadLimitMinutes: 60, moves: [secondMoves[0]] },
    }));
    const secondId = String(secondPrepared.body.data?.confirmationId);
    assert.equal(secondPrepared.raw.includes('sg_confirm'), false);
    const secondReview = await page('/recovery-confirmations/' + secondId, signedIn.cookie);
    assert.equal(secondReview.status, 200);
    assert.match(secondReview.html, new RegExp(stamp + ' second proposal'));
    assert.match(secondReview.html, /Apply to SmartGoal/);
    assert.equal(secondReview.html.includes('type="password"'), false);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: second.goal.id } }), 0);
    const strangerSecond = await page('/recovery-confirmations/' + secondId, strangerPost.cookie);
    assert.match(strangerSecond.html, /No recovery proposal is available/);
    assert.equal(strangerSecond.html.includes(stamp + ' second proposal'), false);
    review = await page('/recovery-confirmations/' + confirmationId, signedIn.cookie);
    assert.equal(review.status, 200);
    assert.match(review.html, /Confirm &lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;plan&quot;/);
    assert.equal(review.html.includes('<script>alert'), false);
    assert.match(review.html, /Private activity/);
    assert.match(review.html, /does not cover every current eligible miss/);
    const wrongCsrf = await page('/recovery-confirmations/' + confirmationId + '/apply', review.cookie, 'POST', { csrf: 'wrong', confirm: 'yes' });
    assert.equal(wrongCsrf.status, 403);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 0);
    const applied = await page('/recovery-confirmations/' + confirmationId + '/apply', review.cookie, 'POST', { csrf: csrfOf(review.html), confirm: 'yes' });
    assert.equal(applied.status, 200);
    assert.match(applied.html, /Recovery applied/);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 1);
    const replay = await page('/recovery-confirmations/' + confirmationId + '/apply', review.cookie, 'POST', { csrf: csrfOf(review.html), confirm: 'yes' });
    assert.notEqual(replay.status, 200);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 1);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: second.goal.id } }), 0);
    const secondApplied = await page('/recovery-confirmations/' + secondId + '/apply', signedIn.cookie, 'POST', {
      csrf: csrfOf(secondReview.html), confirm: 'yes',
    });
    assert.equal(secondApplied.status, 200);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: second.goal.id } }), 1);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: hidden.goal.id } }), 1);
    const expiredSession = sealConfirmationSession({
      csrf: 'csrf-token', userId: owner.id, sessionVersion: 0, exp: Date.now() - 1,
    }, getConfig().jwtAccessSecret);
    assert.equal(openConfirmationSession(expiredSession, getConfig().jwtAccessSecret), null);
    const rewards = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    assert.equal(rewards.xp, 0);
    assert.equal(rewards.sportScore, 0);
    assert.equal(rewards.academyScore, 0);
    assert.equal(rewards.entertainmentScore, 0);
    assert.equal(await prisma.goalStepCompletion.count({ where: { stepId: hidden.step.id } }), 0);

    const listed = await api('GET', '/auth/me/recovery-confirmations');
    assert.equal(listed.headers.get('cache-control'), 'no-store');
    assert.equal(listed.text.includes('applicationToken'), false);
    assert.equal(listed.text.includes(protectedTitle), false);
    const strangerList = await api('GET', '/auth/me/recovery-confirmations', undefined, strangerMobile);
    assert.equal(strangerList.text.includes(rateId), false);
    const strangerApply = await api('POST', '/auth/me/recovery-confirmations/' + rateId + '/apply', { confirm: true }, strangerMobile);
    assert.equal(strangerApply.status, 404);
    assert.equal(await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: rateId } }).then(row => row.consumedAt), null);

    const exact = await weekly(owner.id, stamp + ' exact');
    const exactPlan = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: exact.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const exactMoves = (exactPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0]
      .moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const exactPrepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: exact.goal.id, dailyWorkloadLimitMinutes: 60, moves: exactMoves },
    }));
    const exactId = String(exactPrepared.body.data?.confirmationId);
    const trusted = await api('POST', '/auth/me/recovery-confirmations/' + exactId + '/apply', {
      confirm: true, moves: [{ stepId: 'client', missedDate: '2000-01-01', recoveryDate: '2000-01-02' }], dateVerdict: 'PASS', verifiedCoverage: 99,
    });
    assert.equal(trusted.status, 400);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: exact.goal.id } }), 0);
    const missingConfirm = await api('POST', '/auth/me/recovery-confirmations/' + exactId + '/apply', {});
    assert.equal(missingConfirm.status, 400);
    const exactApplied = await api('POST', '/auth/me/recovery-confirmations/' + exactId + '/apply', { confirm: true });
    assert.equal(exactApplied.status, 201);
    assert.deepEqual(exactApplied.data.moves, exactMoves);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: exact.goal.id } }), exactMoves.length);

    const collision = await weekly(owner.id, stamp + ' collision');
    const collisionPlan = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: collision.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const collisionMoves = (collisionPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0]
      .moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const collisionPrepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: collision.goal.id, dailyWorkloadLimitMinutes: 60, moves: collisionMoves },
    }));
    const collisionId = String(collisionPrepared.body.data?.confirmationId);
    await prisma.goalRecoveryMove.create({ data: {
      goalId: collision.goal.id, stepId: collisionMoves[0].stepId,
      missedDate: new Date(collisionMoves[0].missedDate + 'T00:00:00.000Z'),
      recoveryDate: new Date(collisionMoves[0].recoveryDate + 'T00:00:00.000Z'),
    } });
    const failed = await api('POST', '/auth/me/recovery-confirmations/' + collisionId + '/apply', { confirm: true });
    assert.equal(failed.status, 409);
    const failedRow = await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: collisionId } });
    assert.equal(failedRow.consumedAt, null);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: collision.goal.id } }), 1);

    const tamper = await weekly(owner.id, stamp + ' tamper');
    const tamperPlan = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: tamper.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const tamperMoves = (tamperPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0]
      .moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const tamperPrepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: tamper.goal.id, dailyWorkloadLimitMinutes: 60, moves: tamperMoves },
    }));
    const tamperId = String(tamperPrepared.body.data?.confirmationId);
    const stored = await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: tamperId } });
    const [payload, signature] = stored.applicationToken.split('.');
    await prisma.recoveryConfirmation.update({
      where: { id: tamperId },
      data: { applicationToken: payload + '.' + (signature.endsWith('a') ? signature.slice(0, -1) + 'b' : signature.slice(0, -1) + 'a') },
    });
    const brokenMac = await api('POST', '/auth/me/recovery-confirmations/' + tamperId + '/apply', { confirm: true });
    assert.equal(brokenMac.status, 400);
    assert.equal((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: tamperId } })).consumedAt, null);
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { fingerprint: string };
    claims.fingerprint = 'ab'.repeat(32);
    await prisma.recoveryConfirmation.update({
      where: { id: tamperId },
      data: { applicationToken: issueRecoveryApplication(claims as never, getConfig().jwtAccessSecret) },
    });
    const brokenClaims = await api('POST', '/auth/me/recovery-confirmations/' + tamperId + '/apply', { confirm: true });
    assert.equal(brokenClaims.status, 409);
    assert.equal((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: tamperId } })).consumedAt, null);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: tamper.goal.id } }), 0);

    const revokedGoal = await weekly(owner.id, stamp + ' revoked');
    const revokedPlan = parsed(await writeClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: revokedGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const revokedMoves = (revokedPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const revokedPrepared = parsed(await writeClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: revokedGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [revokedMoves[0]] },
    }));
    const revokedId = String(revokedPrepared.body.data?.confirmationId);
    const removed = await api('DELETE', '/auth/me/mcp-tokens/' + String(issued.data.id));
    assert.equal(removed.status, 200);
    assert.notEqual((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: revokedId } })).invalidatedAt, null);
    const afterRevoke = await api('POST', '/auth/me/recovery-confirmations/' + revokedId + '/apply', { confirm: true });
    assert.equal(afterRevoke.status, 409);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: revokedGoal.goal.id } }), 0);

    const expiredIssued = await api('POST', '/auth/me/mcp-tokens', { includeWrite: true });
    const expiredClient = await session(String(expiredIssued.data.token));
    const expiredGoal = await weekly(owner.id, stamp + ' expired');
    const expiredPlan = parsed(await expiredClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: expiredGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const expiredMoves = (expiredPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const expiredPrepared = parsed(await expiredClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: expiredGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [expiredMoves[0]] },
    }));
    const expiredId = String(expiredPrepared.body.data?.confirmationId);
    await prisma.mcpAccessToken.update({ where: { id: String(expiredIssued.data.id) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const afterExpiry = await api('POST', '/auth/me/recovery-confirmations/' + expiredId + '/apply', { confirm: true });
    assert.equal(afterExpiry.status, 409);
    assert.equal((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: expiredId } })).consumedAt, null);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: expiredGoal.goal.id } }), 0);
    await expiredClient.close();

    const narrowedIssued = await api('POST', '/auth/me/mcp-tokens', { includeWrite: true });
    const narrowedClient = await session(String(narrowedIssued.data.token));
    const narrowedGoal = await weekly(owner.id, stamp + ' narrowed');
    const narrowedPlan = parsed(await narrowedClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: narrowedGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const narrowedMoves = (narrowedPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const narrowedPrepared = parsed(await narrowedClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: narrowedGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [narrowedMoves[0]] },
    }));
    await prisma.mcpAccessToken.update({ where: { id: String(narrowedIssued.data.id) }, data: { scopes: ['goals:read', 'recovery:compute'] } });
    const afterNarrow = await api('POST', '/auth/me/recovery-confirmations/' + String(narrowedPrepared.body.data?.confirmationId) + '/apply', { confirm: true });
    assert.equal(afterNarrow.status, 409);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: narrowedGoal.goal.id } }), 0);
    await narrowedClient.close();

    const passwordGoal = await weekly(owner.id, stamp + ' password');
    const passwordClient = await session(String((await api('POST', '/auth/me/mcp-tokens', { includeWrite: true })).data.token));
    const passwordIssued = await api('GET', '/auth/me/mcp-tokens');
    const passwordTokenId = (passwordIssued.data.tokens as Array<{ id: string; scopes: string[] }>).find(row => row.scopes.includes('recovery:write'))?.id;
    assert.ok(passwordTokenId);
    const passwordPlan = parsed(await passwordClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: passwordGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const passwordMoves = (passwordPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const passwordPrepared = parsed(await passwordClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: passwordGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [passwordMoves[0]] },
    }));
    const passwordId = String(passwordPrepared.body.data?.confirmationId);
    const changed = await api('PUT', '/auth/me/password', { oldPassword: password, newPassword: 'changed-password', confirmNewPassword: 'changed-password' });
    assert.equal(changed.status, 200);
    const revokedSession = await page('/recovery-confirmations/' + passwordId, signedIn.cookie);
    assert.match(revokedSession.html, /Sign in to review a recovery proposal/);
    assert.equal(revokedSession.html.includes('Private activity'), false);
    const restored = await page('/recovery-confirmations/' + passwordId + '/session', revokedSession.cookie, 'POST', {
      csrf: csrfOf(revokedSession.html), email: owner.email, password: 'changed-password',
    });
    assert.equal(restored.status, 303);
    const authenticatedAgain = await page('/recovery-confirmations/' + passwordId, restored.cookie);
    assert.match(authenticatedAgain.html, /No recovery proposal is available/);
    const mobileLogin = await realFetch(base + '/auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: owner.email, password: 'changed-password' }),
    });
    const mobileSession = await mobileLogin.json() as { refreshToken?: string };
    const loggedOut = await realFetch(base + '/auth/logout', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: mobileSession.refreshToken }),
    });
    assert.equal(loggedOut.status, 200);
    const afterLogout = await page('/recovery-confirmations/' + passwordId, restored.cookie);
    assert.match(afterLogout.html, /Sign in to review a recovery proposal/);
    assert.equal(afterLogout.html.includes('Private activity'), false);
    assert.notEqual((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: passwordId } })).invalidatedAt, null);
    const afterPassword = await api('POST', '/auth/me/recovery-confirmations/' + passwordId + '/apply', { confirm: true });
    assert.equal(afterPassword.status, 409);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: passwordGoal.goal.id } }), 0);
    await passwordClient.close();

    const raceGoal = await weekly(owner.id, stamp + ' race');
    const raceIssued = await api('POST', '/auth/me/mcp-tokens', { includeWrite: true });
    const raceClient = await session(String(raceIssued.data.token));
    const racePlan = parsed(await raceClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: raceGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const raceMoves = (racePlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const racePrepared = parsed(await raceClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: raceGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [raceMoves[0]] },
    }));
    const raceId = String(racePrepared.body.data?.confirmationId);
    const raced = await Promise.all([
      api('POST', '/auth/me/recovery-confirmations/' + raceId + '/apply', { confirm: true }),
      api('POST', '/auth/me/recovery-confirmations/' + raceId + '/apply', { confirm: true }),
    ]);
    assert.deepEqual(raced.map(result => result.status).sort(), [201, 409]);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: raceGoal.goal.id } }), 1);
    assert.notEqual((await prisma.recoveryConfirmation.findUniqueOrThrow({ where: { id: raceId } })).consumedAt, null);
    await raceClient.close();

    const limitIssued = await api('POST', '/auth/me/mcp-tokens', { includeWrite: true }, limiterMobile);
    const limitClient = await session(String(limitIssued.data.token));
    const limitGoal = await weekly(limiter.id, stamp + ' limit');
    const limitPlan = parsed(await limitClient.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: limitGoal.goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    const limitMoves = (limitPlan.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }> }>)[0].moves
      .map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    const historical = await prisma.goalRecoveryMove.create({ data: {
      goalId: limitGoal.goal.id, stepId: limitMoves[0].stepId,
      missedDate: new Date('2020-01-01T00:00:00.000Z'), recoveryDate: new Date('2020-01-02T00:00:00.000Z'),
    } });
    for (let index = 0; index < 10; index += 1) {
      const row = parsed(await limitClient.callTool({
        name: 'prepare_recovery_application', arguments: { goalId: limitGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [limitMoves[1]] },
      }));
      assert.equal(row.body.data?.prepared, true, 'proposal ' + index);
    }
    const limited = parsed(await limitClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: limitGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [limitMoves[1]] },
    }));
    assert.equal(limited.body.error?.code, 'PROPOSAL_LIMIT');
    const oldest = await prisma.recoveryConfirmation.findFirstOrThrow({ where: { userId: limiter.id }, orderBy: { createdAt: 'asc' } });
    await prisma.recoveryConfirmation.update({ where: { id: oldest.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const afterCleanup = parsed(await limitClient.callTool({
      name: 'prepare_recovery_application', arguments: { goalId: limitGoal.goal.id, dailyWorkloadLimitMinutes: 60, moves: [limitMoves[1]] },
    }));
    assert.equal(afterCleanup.body.data?.prepared, true);
    assert.equal(await prisma.recoveryConfirmation.findUnique({ where: { id: oldest.id } }), null);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { id: historical.id } }), 1);
    assert.equal(await prisma.goal.count({ where: { title: 'Study Mathematics Daily' } }), beforeDemo);
    await limitClient.close();
    await writeClient.close();
    await readClient.close();
  } finally {
    globalThis.fetch = realFetch;
    server.close();
    await prisma.user.deleteMany({ where: { email: { startsWith: stamp } } });
    await prisma.$disconnect();
  }
});
