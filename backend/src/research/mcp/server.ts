import { Server, specTypeSchemas } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createResearchService } from './service.js';

try {
  const { toolDefinitions, dispatch } = createResearchService();
  const server = new Server({ name: 'smartgoal-research', version: '1.0.0' }, { capabilities: { tools: {} } });
  const listing = specTypeSchemas.ListToolsResult['~standard'].validate({ tools: toolDefinitions });
  if (listing.issues) throw new Error('Invalid tool definitions.');
  server.setRequestHandler('tools/list', () => listing.value);
  server.setRequestHandler('tools/call', (request) => {
    const result = dispatch(request.params.name, request.params.arguments);
    return {
      isError: !result.ok,
      content: [{ type: 'text', text: JSON.stringify(result) }],
    };
  });
  await server.connect(new StdioServerTransport());
} catch {
  process.stderr.write('SmartGoal research MCP failed to start.\n');
  process.exitCode = 1;
}
