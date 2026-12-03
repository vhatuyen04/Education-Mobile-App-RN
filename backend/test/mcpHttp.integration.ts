import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import test from 'node:test';
import { once } from 'node:events';
import bcrypt from 'bcrypt';
import { Client, StreamableHTTPClientTransport, SUPPORTED_PROTOCOL_VERSIONS as clientProtocols } from '@modelcontextprotocol/client';

import { isLoopbackAddress } from '../src/mcp/http.js';
import { withPlannerSlot } from '../src/mcp/plannerSlot.js';

const cursorProtocols = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05', '2024-10-07'];

test('planner slots are released after success and failure', async () => {
  let releaseGate: () => void = () => undefined;
  const gate = new Promise<void>(resolve => { releaseGate = resolve; });
  const first = withPlannerSlot('user', async () => {
    await gate;
    return 'done';
  });
  assert.equal(await withPlannerSlot('user', async () => 'second'), undefined);
  releaseGate();
  assert.equal(await first, 'done');
  await assert.rejects(withPlannerSlot('user', async () => { throw new Error('boom'); }));
  assert.equal(await withPlannerSlot('user', async () => 'after'), 'after');
});

test('loopback recognition accepts only local socket addresses', () => {
  assert.equal(isLoopbackAddress('127.0.0.1'), true);
  assert.equal(isLoopbackAddress('::1'), true);
  assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true);
  assert.equal(isLoopbackAddress('10.1.2.3'), false);
  assert.equal(isLoopbackAddress('192.168.1.20'), false);
  assert.equal(isLoopbackAddress(undefined), false);
});

test('authenticated MCP discovery, recovery checks, token revocation, and local-only access', { timeout: 120_000 }, async () => {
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
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('api.openai.com')) throw new Error('MCP called the recovery model');
    return realFetch(input, init);
  };

  const todayUtc = Date.parse(new Date().toISOString().slice(0, 10));
  const date = (offset: number) => new Date(todayUtc + offset * 86_400_000);
  const civil = (offset: number) => date(offset).toISOString().slice(0, 10);
  const stamp = 'mcp-http-' + Date.now();
  const owner = await prisma.user.create({ data: { email: stamp + '@example.test', passwordHash: await bcrypt.hash('old-password', 4) } });
  const other = await prisma.user.create({ data: { email: stamp + '-other@example.test', passwordHash: 'test' } });
  const racer = await prisma.user.create({ data: { email: stamp + '-race@example.test', passwordHash: 'test' } });
  const mobile = signAccessToken(owner.id, 'USER');
  const otherMobile = signAccessToken(other.id, 'USER');
  const racerMobile = signAccessToken(racer.id, 'USER');
  const server = createServer().app.listen(0, '0.0.0.0');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;
  const logged: string[] = [];
  const originals = [console.log, console.info, console.warn, console.error];
  const methods = ['log', 'info', 'warn', 'error'] as const;
  for (const method of methods) {
    console[method] = (...args: unknown[]) => { logged.push(args.map(value => String(value)).join(' ')); };
  }

  function raw(url: string, method: string, headers: Record<string, string>, body?: string) {
    return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
      const req = http.request(url, { method, headers }, response => {
        const chunks: Buffer[] = [];
        response.on('data', chunk => chunks.push(Buffer.from(chunk)));
        response.on('end', () => resolve({
          status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8'),
        }));
      });
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
  }

  async function api(method: string, path: string, body?: unknown, bearer = mobile) {
    const response = await realFetch(base + '/auth' + path, {
      method,
      headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json() };
  }

  async function session(token: string) {
    const client = new Client({ name: 'smartgoal-mcp-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), { authProvider: { token: async () => token } });
    await client.connect(transport);
    return { client, transport };
  }

  function text(result: { content: Array<{ type: string; text?: string }>; isError?: boolean }) {
    const rawText = result.content.find(item => item.type === 'text')?.text ?? '';
    return { isError: Boolean(result.isError), body: JSON.parse(rawText) as { ok: boolean; data?: Record<string, unknown>; error?: { code: string } } };
  }

  try {
    assert.deepEqual(clientProtocols, cursorProtocols);
    const raced = await Promise.all(Array.from({ length: 8 }, () => api('POST', '/me/mcp-tokens', {}, racerMobile)));
    assert.equal(raced.filter(result => result.status === 201).length, 5);
    assert.equal(raced.filter(result => result.status === 409).length, 3);
    const issued = await api('POST', '/me/mcp-tokens', {});
    assert.equal(issued.status, 201);
    const mcpToken = String(issued.data.token);
    assert.match(mcpToken, /^sgmcp_/);
    assert.equal(issued.data.cursorConfig.includes(mcpToken), false);
    assert.match(issued.data.cursorConfig, /\$\{env:SMARTGOAL_MCP_TOKEN\}/);
    assert.match(issued.data.serverUrl, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    const listed = await api('GET', '/me/mcp-tokens');
    assert.equal(JSON.stringify(listed.data).includes(mcpToken), false);
    assert.equal(listed.data.tokens.some((row: { tokenPrefix: string }) => mcpToken.startsWith(row.tokenPrefix)), true);

    const connected = await session(mcpToken);
    assert.equal(connected.client.getServerVersion()?.name, 'smartgoal');
    assert.ok(connected.transport.protocolVersion && cursorProtocols.includes(connected.transport.protocolVersion));
    const tools = await connected.client.listTools();
    assert.deepEqual(tools.tools.map(tool => tool.name), [
      'list_goals', 'get_recovery_context', 'generate_rule_recovery_plan', 'verify_recovery_plan', 'prepare_recovery_application',
    ]);
    assert.ok(tools.tools.filter(tool => tool.name !== 'prepare_recovery_application').every(tool => tool.annotations?.readOnlyHint));
    assert.equal(tools.tools.find(tool => tool.name === 'prepare_recovery_application')?.annotations?.readOnlyHint, false);

    const goal = await prisma.goal.create({ data: { userId: owner.id, title: 'Private practice', createdAt: date(-40), dueAt: date(17) } });
    const step = await prisma.goalStep.create({ data: {
      goalId: goal.id, text: 'Private activity', createdAt: date(-40), repeat: 'weekly', repeatDay: date(2).getUTCDay(), durationMinutes: 25,
    } });
    await prisma.goal.create({ data: { userId: other.id, title: 'Someone else', createdAt: date(-2), dueAt: date(10) } });
    const goals = text(await connected.client.callTool({ name: 'list_goals', arguments: {} }));
    assert.equal(goals.isError, false);
    assert.deepEqual((goals.body.data?.goals as Array<{ title: string }>).map(item => item.title), ['Private practice']);
    const context = text(await connected.client.callTool({ name: 'get_recovery_context', arguments: { goalId: goal.id } }));
    assert.equal(context.isError, false);
    assert.equal(JSON.stringify(context.body).includes('fingerprint'), false);
    assert.equal(JSON.stringify(context.body).includes('applyToken'), false);
    const required = context.body.data?.required as Array<{ itemId: string; missedDate: string }>;
    assert.deepEqual(required.map(item => item.missedDate), [civil(-12), civil(-5)]);

    const generated = text(await connected.client.callTool({
      name: 'generate_rule_recovery_plan',
      arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    assert.equal(generated.body.data?.outcome, 'VERIFIED_FULL_RECOVERY');
    assert.equal(generated.body.data?.fullRecovery, true);
    const fullMoves = (generated.body.data?.candidates as Array<{ moves: Array<{ stepId: string; missedDate: string; recoveryDate: string }>; recoveryKind: string }>)[0];
    assert.equal(fullMoves.recoveryKind, 'full');
    const proposed = fullMoves.moves.map(move => ({ stepId: move.stepId, missedDate: move.missedDate, recoveryDate: move.recoveryDate }));
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 0);
    const again = text(await connected.client.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    assert.equal(again.body.data?.outcome, 'VERIFIED_FULL_RECOVERY');

    const partial = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60, moves: [proposed[0]] },
    }));
    assert.equal(partial.body.data?.dateVerdict, 'PASS');
    assert.equal(partial.body.data?.recoveryKind, 'partial');
    assert.equal(partial.body.data?.fullRecovery, false);
    assert.equal(partial.body.data?.requestedCount, 2);
    assert.equal(partial.body.data?.verifiedRecoverableCount, 1);
    assert.equal(partial.body.data?.remainingMissedCount, 1);
    assert.equal(partial.body.data?.outcome, 'PASS');

    const unknownGoal = await prisma.goal.create({ data: { userId: owner.id, title: 'Unknown duration', createdAt: date(-3), dueAt: date(5) } });
    const unknownStep = await prisma.goalStep.create({ data: {
      goalId: unknownGoal.id, text: 'Unmeasured task', createdAt: date(-3), dueAt: date(-1),
    } });
    const unknown = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: {
        goalId: unknownGoal.id, dailyWorkloadLimitMinutes: 60,
        moves: [{ stepId: unknownStep.id, missedDate: civil(-1), recoveryDate: civil(1) }],
      },
    }));
    assert.equal(unknown.body.data?.dateVerdict, 'UNKNOWN');
    assert.notEqual(unknown.body.data?.dateVerdict, 'FAIL');
    assert.equal(unknown.body.data?.recoveryKind, 'unknown');
    assert.equal(unknown.body.data?.fullRecovery, false);
    assert.equal(unknown.body.data?.verifiedRecoverableCount, 0);

    const duplicate = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60, moves: [proposed[0], proposed[0]] },
    }));
    assert.equal(duplicate.body.data?.dateVerdict, 'FAIL');
    assert.ok((duplicate.body.data?.violationCodes as string[]).includes('DUPLICATE_OCCURRENCE'));
    const foreign = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: {
        goalId: goal.id, dailyWorkloadLimitMinutes: 60,
        moves: [{ stepId: unknownStep.id, missedDate: civil(-12), recoveryDate: civil(2) }],
      },
    }));
    assert.ok((foreign.body.data?.violationCodes as string[]).includes('FOREIGN_OCCURRENCE'));
    const ineligible = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: {
        goalId: goal.id, dailyWorkloadLimitMinutes: 60,
        moves: [{ stepId: step.id, missedDate: civil(-30), recoveryDate: civil(2) }],
      },
    }));
    assert.ok((ineligible.body.data?.violationCodes as string[]).includes('INELIGIBLE_OCCURRENCE'));
    const otherStep = await prisma.goalStep.create({ data: {
      goalId: goal.id, text: 'Other activity', createdAt: date(-40), repeat: 'weekly', repeatDay: date(3).getUTCDay(), durationMinutes: 20,
    } });
    const outside = text(await connected.client.callTool({
      name: 'verify_recovery_plan',
      arguments: {
        goalId: goal.id, dailyWorkloadLimitMinutes: 60, selectedStepIds: [otherStep.id],
        moves: [proposed[0]],
      },
    }));
    assert.ok((outside.body.data?.violationCodes as string[]).includes('OUT_OF_SELECTION'));
    const selective = text(await connected.client.callTool({
      name: 'generate_rule_recovery_plan',
      arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60, selectedStepIds: [step.id] },
    }));
    assert.equal(selective.body.data?.outcome, 'VERIFIED_SELECTIVE_RECOVERY');
    assert.equal(selective.body.data?.fullRecovery, false);

    await prisma.goal.update({ where: { id: goal.id }, data: { dueAt: date(4) } });
    await prisma.goalStep.update({ where: { id: step.id }, data: {
      repeat: 'custom', repeatDay: null, customDates: [-4, -3, -2, -1, 3].map(civil),
    } });
    await prisma.goalRecoveryMove.create({ data: { goalId: goal.id, stepId: step.id, missedDate: date(-4), recoveryDate: date(4) } });
    await prisma.goalStep.create({ data: {
      goalId: goal.id, createdAt: date(0), text: 'Background', repeat: 'daily', durationMinutes: 5,
    } });
    const partialPlan = text(await connected.client.callTool({
      name: 'generate_rule_recovery_plan',
      arguments: {
        goalId: goal.id, selectedStepIds: [step.id],
        availability: { unavailableDates: [civil(1)], unavailableWeekdays: [], workload: { status: 'LIMITED', minutes: 30 } },
      },
    }));
    assert.equal(partialPlan.body.data?.outcome, 'VERIFIED_PARTIAL_RECOVERY');
    assert.equal(partialPlan.body.data?.fullRecovery, false);
    assert.equal(JSON.stringify(partialPlan.body).includes('applyToken'), false);
    assert.equal(JSON.stringify(partialPlan.body).includes('VERIFIED_FULL'), false);
    const partialCandidate = (partialPlan.body.data?.candidates as Array<{ recoveryKind: string; verifiedRecoverableCount: number; requestedCount: number }>)[0];
    assert.equal(partialCandidate.recoveryKind, 'partial');
    assert.ok(partialCandidate.verifiedRecoverableCount < partialCandidate.requestedCount);
    assert.equal(await prisma.goalRecoveryMove.count({ where: { goalId: goal.id } }), 1);

    const { createMcpTokenMaterial, issueMcpToken } = await import('../src/mcp/tokens.js');
    const readOnly = createMcpTokenMaterial();
    await prisma.mcpAccessToken.create({
      data: {
        userId: owner.id, tokenHash: readOnly.tokenHash, tokenPrefix: readOnly.tokenPrefix,
        scopes: ['goals:read'], expiresAt: readOnly.expiresAt,
      },
    });
    const readSession = await session(readOnly.token);
    const denied = text(await readSession.client.callTool({
      name: 'generate_rule_recovery_plan', arguments: { goalId: goal.id, dailyWorkloadLimitMinutes: 60 },
    }));
    assert.equal(denied.isError, true);
    assert.equal(denied.body.error?.code, 'INSUFFICIENT_SCOPE');
    await readSession.client.close();

    const otherIssued = await issueMcpToken(prisma, other.id);
    const otherSession = await session(otherIssued.token);
    const foreignGoal = text(await otherSession.client.callTool({ name: 'get_recovery_context', arguments: { goalId: goal.id } }));
    const otherGoals = text(await otherSession.client.callTool({ name: 'list_goals', arguments: {} }));
    await otherSession.client.close();
    assert.equal(foreignGoal.isError, true);
    assert.equal(foreignGoal.body.error?.code, 'NOT_FOUND');
    assert.deepEqual((otherGoals.body.data?.goals as Array<{ title: string }>).map(item => item.title), ['Someone else']);

    const malformed = text(await connected.client.callTool({ name: 'list_goals', arguments: { limit: 1, extra: true } }));
    assert.equal(malformed.body.error?.code, 'INVALID_INPUT');
    const oversized = await raw(base + '/mcp', 'POST', {
      authorization: 'Bearer ' + mcpToken, 'content-type': 'application/json',
    }, JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { padding: 'x'.repeat(70_000) } }));
    assert.equal(oversized.status, 413);

    const badHost = await raw(base + '/mcp', 'POST', { host: 'evil.example', authorization: 'Bearer ' + mcpToken, 'content-type': 'application/json' }, '{}');
    assert.equal(badHost.status, 403);
    const badOrigin = await raw(base + '/mcp', 'POST', {
      host: '127.0.0.1:' + address.port, origin: 'http://evil.example', authorization: 'Bearer ' + mcpToken, 'content-type': 'application/json',
    }, '{}');
    assert.equal(badOrigin.status, 403);
    const restWithForeignHost = await raw(base + '/health', 'GET', { host: '10.1.2.3' });
    assert.equal(restWithForeignHost.status, 200);
    const goalsOnLanHost = await raw(base + '/auth/goals', 'GET', { host: '10.1.2.3', authorization: 'Bearer ' + mobile });
    assert.equal(goalsOnLanHost.status, 200);

    const lan = Object.values(os.networkInterfaces()).flatMap(entries => entries ?? [])
      .find(entry => String(entry.family) === 'IPv4' && !entry.internal);
    assert.ok(lan, 'A non-loopback IPv4 address is required to prove the socket restriction');
    const remoteMcp = await raw('http://' + lan.address + ':' + address.port + '/mcp', 'POST', {
      authorization: 'Bearer ' + mcpToken, 'content-type': 'application/json',
    }, '{}');
    assert.equal(remoteMcp.status, 403);
    const remoteRest = await raw('http://' + lan.address + ':' + address.port + '/health', 'GET', {});
    assert.equal(remoteRest.status, 200);

    const jwtOnMcp = await raw(base + '/mcp', 'POST', { authorization: 'Bearer ' + mobile, 'content-type': 'application/json' }, '{}');
    assert.equal(jwtOnMcp.status, 401);
    assert.equal(jwtOnMcp.headers['www-authenticate'], undefined);
    const mcpOnRest = await api('GET', '/goals', undefined, mcpToken);
    assert.equal(mcpOnRest.status, 401);

    const revoked = await api('DELETE', '/me/mcp-tokens/' + issued.data.id);
    assert.equal(revoked.status, 200);
    const afterRevoke = await raw(base + '/mcp', 'POST', { authorization: 'Bearer ' + mcpToken, 'content-type': 'application/json' }, JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } },
    }));
    assert.equal(afterRevoke.status, 401);
    const password = await api('PUT', '/me/password', { oldPassword: 'old-password', newPassword: 'new-password', confirmNewPassword: 'new-password' });
    assert.equal(password.status, 200);
    const replacement = await api('POST', '/me/mcp-tokens', {});
    assert.equal(replacement.status, 201);
    await prisma.mcpAccessToken.update({ where: { id: replacement.data.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await raw(base + '/mcp', 'POST', { authorization: 'Bearer ' + replacement.data.token, 'content-type': 'application/json' }, '{}');
    assert.equal(expired.status, 401);
    assert.equal(logged.some(line => line.includes(mcpToken) || line.includes(String(replacement.data.token))), false);
    await connected.client.close();
  } finally {
    console.log = originals[0];
    console.info = originals[1];
    console.warn = originals[2];
    console.error = originals[3];
    globalThis.fetch = realFetch;
    server.close();
    await prisma.user.deleteMany({ where: { email: { startsWith: stamp } } });
    await prisma.$disconnect();
  }
});
