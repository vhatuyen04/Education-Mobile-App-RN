import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

import { createResearchService } from '../src/research/mcp/service.js';

test('research MCP discovers read-only tools and matches direct dispatch over stdio', { timeout: 15_000 }, async () => {
  const service = createResearchService();
  const client = new Client({ name: 'smartgoal-offline-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../src/research/mcp/server.ts', import.meta.url))],
    cwd: fileURLToPath(new URL('../', import.meta.url)),
  });
  const hidden = /expectedFeasibility|referenceSolutions|requiresBacktracking|daily-feasible|deadline-already-past|overflow-28|Learn Java Every Day|Study Java/i;
  async function call(name: string, args: Record<string, unknown>) {
    const remote = await client.callTool({ name, arguments: args });
    const direct = service.dispatch(name, args);
    assert.deepEqual(remote.content, [{ type: 'text', text: JSON.stringify(direct) }]);
    assert.equal(Boolean(remote.isError), !direct.ok);
    assert.doesNotMatch(JSON.stringify(remote), hidden);
    return direct;
  }

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name), [
      'get_recovery_context', 'generate_rule_recovery_plan', 'verify_recovery_plan',
    ]);
    assert.ok(tools.every(tool => tool.annotations?.readOnlyHint));
    assert.deepEqual(tools.map(tool => tool.inputSchema), service.toolDefinitions.map(tool => tool.inputSchema));
    assert.doesNotMatch(JSON.stringify(tools), hidden);

    for (let index = 1; index <= 42; index++) {
      const args = { caseId: 'C' + String(index).padStart(2, '0') };
      assert.equal((await call('get_recovery_context', args)).ok, true);
      assert.equal((await call('generate_rule_recovery_plan', args)).ok, true);
    }
    const context = await call('get_recovery_context', { caseId: 'C01' });
    assert.ok(context.ok && 'steps' in context.data);
    assert.equal(context.data.steps[0].durationMinutes, 30);
    assert.ok(context.data.occurrences.some(occurrence => occurrence.status === 'DONE'));
    assert.deepEqual(context.data.required.map(item => item.itemId), ['R1', 'R2']);

    const plan = await call('generate_rule_recovery_plan', { caseId: 'C01' });
    assert.ok(plan.ok && 'outcome' in plan.data);
    assert.equal(plan.data.outcome, 'PLAN_GENERATED');
    assert.equal(plan.data.verification?.dateVerdict, 'PASS');

    const missing = await call('generate_rule_recovery_plan', { caseId: 'C27' });
    assert.ok(missing.ok && 'outcome' in missing.data);
    assert.equal(missing.data.outcome, 'INSUFFICIENT_INFORMATION');
    const exhausted = await call('generate_rule_recovery_plan', { caseId: 'C37' });
    assert.ok(exhausted.ok && 'outcome' in exhausted.data);
    assert.equal(exhausted.data.outcome, 'SEARCH_FAILED');
    assert.equal(exhausted.data.searchNodes, 256);
    assert.equal(exhausted.data.candidate, null);

    const valid = await call('verify_recovery_plan', {
      caseId: 'C01', assignments: [
        { itemId: 'R1', recoveryDate: '2026-11-21' },
        { itemId: 'R2', recoveryDate: '2026-11-22' },
      ],
    });
    assert.ok(valid.ok && 'dateVerdict' in valid.data);
    assert.equal(valid.data.dateVerdict, 'PASS');
    assert.deepEqual(valid.data.verifiedCoverage, { covered: 2, required: 2 });

    const incomplete = await call('verify_recovery_plan', { caseId: 'C01', assignments: [] });
    assert.ok(incomplete.ok && 'dateVerdict' in incomplete.data);
    assert.equal(incomplete.data.dateVerdict, 'FAIL');
    assert.ok(incomplete.data.violationCodes.includes('REQUIRED_MISSING'));

    const item = { itemId: 'R1', recoveryDate: '2026-11-21' };
    for (const [name, args, code] of [
      ['get_recovery_context', { caseId: 'C99' }, 'UNKNOWN_CASE'],
      ['get_recovery_context', { caseId: 'daily-feasible' }, 'INVALID_INPUT'],
      ['get_recovery_context', { caseId: 'C01', expectedFeasibility: 'daily-feasible' }, 'INVALID_INPUT'],
      ['verify_recovery_plan', { caseId: 'C01', assignments: [{ ...item, referenceSolutions: 'daily-feasible' }] }, 'INVALID_INPUT'],
      ['verify_recovery_plan', { caseId: 'C01', assignments: [{ ...item, recoveryDate: '2026-02-31' }] }, 'INVALID_INPUT'],
      ['verify_recovery_plan', { caseId: 'C01', assignments: [{ ...item, itemId: 'R48' }] }, 'INVALID_ASSIGNMENTS'],
      ['verify_recovery_plan', { caseId: 'C01', assignments: [item, item] }, 'INVALID_ASSIGNMENTS'],
      ['daily-feasible', { caseId: 'C01' }, 'UNKNOWN_TOOL'],
    ] as const) {
      const result = await call(name, args);
      assert.ok(!result.ok);
      assert.equal(result.error.code, code);
    }
  } finally {
    await client.close();
  }
});
