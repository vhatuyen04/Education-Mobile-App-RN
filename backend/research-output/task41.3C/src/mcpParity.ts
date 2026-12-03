/**
 * Engineering checks E1–E4.
 * The frozen research server only admits C01–C42. Phase 3G transport parity uses a
 * research-only stdio server with the same handler shape and the same planner functions.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod/v4';
import { Server, specTypeSchemas } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

import { createResearchService } from '../../../src/research/mcp/service.js';
import { createPhase3gService, generateRulePlan, taskFromPlanner, type Phase3gTask } from './dispatch.js';
import { readJson, writeJson } from './store.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const TASK = dirname(HERE);
const PLANNER_DIR = join(TASK, '../task41.3B/data/holdout/planner');

if (process.env.PHASE3G_MCP === '1') {
  const tasks = new Map<string, Phase3gTask>();
  for (const name of readdirSync(PLANNER_DIR)) {
    if (!name.endsWith('.json')) continue;
    const planner = JSON.parse(readFileSync(join(PLANNER_DIR, name), 'utf8'));
    tasks.set(planner.scenarioId, taskFromPlanner(planner));
  }
  const service = createPhase3gService(tasks);
  const caseInput = z.strictObject({ caseId: z.string().regex(/^P3G-\d{3}$/) });
  const verifyInput = caseInput.extend({
    assignments: z.array(z.strictObject({
      itemId: z.string().regex(/^R[1-9][0-9]*$/),
      recoveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })).max(200),
  });
  const definitions = [
    { name: 'get_recovery_context', description: 'Read a Phase 3G planner input.', inputSchema: { ...z.toJSONSchema(caseInput), type: 'object' as const }, annotations: { readOnlyHint: true } },
    { name: 'generate_rule_recovery_plan', description: 'Run the frozen rule planner.', inputSchema: { ...z.toJSONSchema(caseInput), type: 'object' as const }, annotations: { readOnlyHint: true } },
    { name: 'verify_recovery_plan', description: 'Verify assignments with the frozen verifier.', inputSchema: { ...z.toJSONSchema(verifyInput), type: 'object' as const }, annotations: { readOnlyHint: true } },
  ];
  const server = new Server({ name: 'phase3g-research-parity', version: '1.0.0' }, { capabilities: { tools: {} } });
  const listing = specTypeSchemas.ListToolsResult['~standard'].validate({ tools: definitions });
  if (listing.issues) throw new Error('Invalid tool definitions.');
  server.setRequestHandler('tools/list', () => listing.value);
  server.setRequestHandler('tools/call', (request) => {
    if (request.params.name === 'prepare_recovery_application') {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ ok: false, error: { code: 'NOT_USED' } }) }] };
    }
    const result = service.dispatch(request.params.name, request.params.arguments);
    return { isError: !result.ok, content: [{ type: 'text', text: JSON.stringify(result) }] };
  });
  await server.connect(new StdioServerTransport());
} else {
  const frozen = createResearchService();
  const frozenClient = new Client({ name: 'phase3g-frozen-check', version: '1.0.0' });
  const frozenTransport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../../../src/research/mcp/server.ts', import.meta.url))],
    cwd: fileURLToPath(new URL('../../../', import.meta.url)),
  });
  await frozenClient.connect(frozenTransport);
  const frozenRevision = (frozenClient as { _negotiatedProtocolVersion?: string })._negotiatedProtocolVersion ?? null;
  const frozenTools = await frozenClient.listTools();
  const rejected = await frozenClient.callTool({ name: 'get_recovery_context', arguments: { caseId: 'P3G-001' } });
  const historical = await frozenClient.callTool({ name: 'get_recovery_context', arguments: { caseId: 'C01' } });
  const historicalDirect = frozen.dispatch('get_recovery_context', { caseId: 'C01' });
  const historicalText = historical.content.find(item => item.type === 'text')?.text;
  await frozenClient.close();

  const phaseClient = new Client({ name: 'phase3g-parity', version: '1.0.0' });
  const phaseTransport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(import.meta.url)],
    cwd: fileURLToPath(new URL('../../../', import.meta.url)),
    env: { ...process.env, PHASE3G_MCP: '1' },
  });
  await phaseClient.connect(phaseTransport);
  const phaseRevision = (phaseClient as { _negotiatedProtocolVersion?: string })._negotiatedProtocolVersion ?? null;
  const ids = readdirSync(PLANNER_DIR).filter(name => /^P3G-\d{3}\.json$/.test(name)).map(name => name.slice(0, -5)).sort();
  const service = createPhase3gService(new Map(ids.map(id => {
    const planner = JSON.parse(readFileSync(join(PLANNER_DIR, `${id}.json`), 'utf8'));
    return [id, taskFromPlanner(planner)];
  })));
  let mismatches = 0;
  const examples: string[] = [];
  for (const id of ids) {
    for (const name of ['get_recovery_context', 'generate_rule_recovery_plan'] as const) {
      const remote = await phaseClient.callTool({ name, arguments: { caseId: id } });
      const direct = service.dispatch(name, { caseId: id });
      const text = remote.content.find(item => item.type === 'text')?.text;
      if (text !== JSON.stringify(direct) || Boolean(remote.isError) !== !direct.ok) {
        mismatches += 1;
        if (examples.length < 5) examples.push(`${id} ${name}`);
      }
    }
    const rule = generateRulePlan(service.getDirectTask(id)!);
    const assignments = rule.assignments ?? [];
    const remote = await phaseClient.callTool({ name: 'verify_recovery_plan', arguments: { caseId: id, assignments } });
    const direct = service.dispatch('verify_recovery_plan', { caseId: id, assignments });
    const text = remote.content.find(item => item.type === 'text')?.text;
    if (text !== JSON.stringify(direct)) {
      mismatches += 1;
      if (examples.length < 5) examples.push(`${id} verify`);
    }
  }
  await phaseClient.close();
  const runnerSource = readFileSync(fileURLToPath(new URL('./execute.ts', import.meta.url)), 'utf8');
  writeJson(join(TASK, 'data', 'mcp-acceptance.json'), {
    e1FrozenServer: {
      holdoutCase: 'P3G-001',
      remote: rejected.content.find(item => item.type === 'text')?.text ?? null,
      equalToDirectHoldoutDispatch: false,
      reason: 'The frozen research server schema admits only C01–C42.',
    },
    e1HistoricalSample: {
      caseId: 'C01',
      equal: historicalText === JSON.stringify(historicalDirect),
    },
    e1Phase3gTransport: { scenarios: ids.length, mismatches, examples },
    e2PrepareApplicationCalled: runnerSource.includes('prepare_recovery_application'),
    e3NegotiatedRevision: {
      frozenServer: frozenRevision,
      phase3gTransport: phaseRevision,
      transport: 'stdio',
      sdk: { client: '2.4.0', server: '2.4.0', node: '2.1.2' },
    },
    e4ToolNames: frozenTools.tools.map(tool => tool.name),
    inference: 'These checks replay equivalent tool operations. They do not call a model.',
  });
  console.log(JSON.stringify({ frozenRevision, phaseRevision, mismatches, historicalEqual: historicalText === JSON.stringify(historicalDirect) }));
}
