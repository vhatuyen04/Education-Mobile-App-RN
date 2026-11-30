import assert from 'node:assert/strict';
import test from 'node:test';

import { createOpenAiRecoveryClient, usesCompletionTokenLimit } from '../src/research/llm/llmClient.ts';

const request = {
  messages: [{ role: 'user' as const, content: 'Return JSON.' }],
  temperature: 0,
  jsonObject: true,
  maxOutputTokens: 2000,
};

function capture(model: string, reasoningEffort?: 'low' | 'medium' | 'high') {
  let body: Record<string, unknown> = {};
  const fetchImpl: typeof fetch = async (_url, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }));
  };
  const client = createOpenAiRecoveryClient({ apiKey: 'sk-test', model, ...(reasoningEffort ? { reasoningEffort } : {}), fetchImpl });
  return { client, read: () => body };
}

test('gpt-4o-mini keeps max_tokens and ignores reasoning settings', async () => {
  assert.equal(usesCompletionTokenLimit('gpt-4o-mini'), false);
  assert.equal(usesCompletionTokenLimit('gpt-4.1'), false);
  const captured = capture('gpt-4o-mini', 'high');
  const result = await captured.client.complete(request);
  const body = captured.read();
  assert.equal(captured.client.model, 'gpt-4o-mini');
  assert.equal(body.max_tokens, 2000);
  assert.equal('max_completion_tokens' in body, false);
  assert.equal('reasoning_effort' in body, false);
  assert.equal(result.outputTokens, 2);
});

test('gpt-5.4 uses a completion-token budget and configurable reasoning effort', async () => {
  assert.equal(usesCompletionTokenLimit('gpt-5.4'), true);
  assert.equal(usesCompletionTokenLimit('gpt-5.5'), true);
  const captured = capture('gpt-5.4', 'high');
  await captured.client.complete(request);
  const body = captured.read();
  assert.equal(body.max_completion_tokens, 16000);
  assert.equal(body.reasoning_effort, 'high');
  assert.equal('max_tokens' in body, false);
  assert.equal('temperature' in body, false);
  assert.deepEqual(body.response_format, { type: 'json_object' });

  const defaults = capture('gpt-5.4');
  await defaults.client.complete(request);
  assert.equal(defaults.read().reasoning_effort, 'medium');
});
