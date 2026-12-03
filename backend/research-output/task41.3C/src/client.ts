/**
 * Research-only Chat Completions client.
 * The request body matches the frozen non-reasoning client.
 * Transient retries and the spending ledger live here so the frozen client file stays unchanged.
 */
import { LlmProviderError, redactSecrets, type LlmClient, type LlmCompletion, type LlmCompletionRequest } from '../../../src/research/llm/llmClient.js';
import { createJson, readJson, writeJson } from './store.js';

export const MODEL_ID = 'gpt-4o-mini-2024-07-18';
export const PRICE = {
  inputPerMillionUsd: 0.15,
  cachedInputPerMillionUsd: 0.075,
  outputPerMillionUsd: 0.6,
  source: 'https://developers.openai.com/api/docs/models/gpt-4o-mini',
  verifiedOn: '2026-12-03',
};
export const SPENDING_CAP_USD = 7.2;

export type AttemptRecord = {
  logicalCallId: string;
  physicalAttemptId: string;
  stage: 'B' | 'C';
  scenarioId: string;
  trial: number;
  startedAt: string;
  finishedAt: string;
  httpStatus: number | null;
  transient: boolean;
  providerError: string | null;
  reportedModel: string | null;
  request: LlmCompletionRequest;
  responseText: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  usageMissing: boolean;
  estimatedCostUsd: number | null;
  budgetChargeUsd: number;
  budgetChargeSource: 'provider_usage' | 'reservation_because_usage_missing' | 'archived_replay';
};

type Ledger = {
  spentUsd: number;
  reservedUsd: number;
  logicalCalls: number;
  physicalAttempts: number;
  missingUsage: number;
  concurrency: 1 | 2;
  stopped: string | null;
};

export class BudgetStopped extends Error {
  constructor() {
    super('spending_cap');
    this.name = 'BudgetStopped';
  }
}

let queue: Promise<unknown> = Promise.resolve();
let inFlight = 0;

function exclusive<T>(run: () => T): Promise<T> {
  const next = queue.then(run, run);
  queue = next.then(() => undefined, () => undefined);
  return next;
}

export function ledgerPath(root: string): string {
  return `${root}/ledger.json`;
}

function loadLedger(root: string): Ledger {
  return readJson<Ledger>(ledgerPath(root)) ?? {
    spentUsd: 0, reservedUsd: 0, logicalCalls: 0, physicalAttempts: 0, missingUsage: 0, concurrency: 2, stopped: null,
  };
}

function saveLedger(root: string, ledger: Ledger): void {
  writeJson(ledgerPath(root), ledger);
}

export function estimateCost(request: LlmCompletionRequest): number {
  const characters = JSON.stringify(request.messages).length;
  const inputTokens = Math.ceil(characters / 4);
  return (inputTokens * PRICE.inputPerMillionUsd + request.maxOutputTokens * PRICE.outputPerMillionUsd) / 1_000_000;
}

function actualCost(input: number, cached: number, output: number): number {
  const fresh = Math.max(0, input - cached);
  return (fresh * PRICE.inputPerMillionUsd + cached * PRICE.cachedInputPerMillionUsd + output * PRICE.outputPerMillionUsd) / 1_000_000;
}

function attemptFile(root: string, record: Pick<AttemptRecord, 'scenarioId' | 'trial' | 'stage' | 'physicalAttemptId'>): string {
  return `${root}/attempts/${record.scenarioId}/trial-${record.trial}/${record.stage}/${record.physicalAttemptId}.json`;
}

export function successfulAttempt(root: string, logicalCallId: string): AttemptRecord | null {
  const match = /^(.+)\/trial-(\d+)\/([BC])$/.exec(logicalCallId);
  if (!match) return null;
  const directory = `${root}/attempts/${match[1]}/trial-${match[2]}/${match[3]}`;
  const stored = readJson<string[]>(`${directory}/index.json`) ?? [];
  for (const id of stored) {
    const record = readJson<AttemptRecord>(`${directory}/${id}.json`);
    if (record?.responseText) return record;
  }
  return null;
}

function remember(root: string, record: AttemptRecord): void {
  const directory = attemptFile(root, record).replace(/[/\\][^/\\]+$/, '');
  const indexPath = `${directory}/index.json`;
  const index = readJson<string[]>(indexPath) ?? [];
  if (!index.includes(record.physicalAttemptId)) index.push(record.physicalAttemptId);
  const created = createJson(attemptFile(root, record), record);
  if (!created) throw new Error(`Attempt ${record.physicalAttemptId} already exists.`);
  writeJson(indexPath, index);
}

export function createRecordingClient(options: {
  root: string;
  apiKey: string;
  scenarioId: string;
  trial: number;
  fetchImpl?: typeof fetch;
}): LlmClient & { calls: AttemptRecord[] } {
  const calls: AttemptRecord[] = [];
  let stage: 'B' | 'C' = 'B';
  const apiKey = options.apiKey;
  return {
    provider: 'openai',
    model: MODEL_ID,
    calls,
    async complete(request) {
      const current = stage;
      stage = 'C';
      const logicalCallId = `${options.scenarioId}/trial-${options.trial}/${current}`;
      const archived = successfulAttempt(options.root, logicalCallId);
      if (archived?.responseText) {
        const replay: AttemptRecord = {
          ...archived,
          physicalAttemptId: `${logicalCallId}/replay`,
          budgetChargeUsd: 0,
          budgetChargeSource: 'archived_replay',
        };
        calls.push(replay);
        return { text: archived.responseText, inputTokens: archived.inputTokens, outputTokens: archived.outputTokens, estimatedCostUsd: archived.estimatedCostUsd };
      }
      const reservation = estimateCost(request);
      const allowed = await exclusive(() => {
        const ledger = loadLedger(options.root);
        if (ledger.stopped) return false;
        if (ledger.spentUsd + ledger.reservedUsd + reservation > SPENDING_CAP_USD + 1e-9) {
          ledger.stopped = 'spending_cap';
          saveLedger(options.root, ledger);
          return false;
        }
        ledger.reservedUsd = Number((ledger.reservedUsd + reservation).toFixed(8));
        ledger.logicalCalls += 1;
        saveLedger(options.root, ledger);
        return true;
      });
      if (!allowed) throw new BudgetStopped();
      try {
        await acquireSlot(options.root);
        try {
          return await sendWithRetries(options, request, logicalCallId, current, reservation, calls);
        } finally {
          inFlight -= 1;
        }
      } finally {
        await exclusive(() => {
          const ledger = loadLedger(options.root);
          ledger.reservedUsd = Number(Math.max(0, ledger.reservedUsd - reservation).toFixed(8));
          saveLedger(options.root, ledger);
        });
      }
    },
  };

  async function sendWithRetries(
    clientOptions: typeof options,
    request: LlmCompletionRequest,
    logicalCallId: string,
    current: 'B' | 'C',
    reservation: number,
    sink: AttemptRecord[],
  ): Promise<LlmCompletion> {
    let lastError = 'provider_error';
    const priorAttempts = readJson<string[]>(`${options.root}/attempts/${options.scenarioId}/trial-${options.trial}/${current}/index.json`)?.length ?? 0;
    if (priorAttempts >= 3) throw new LlmProviderError('retry budget already used');
    for (let attempt = priorAttempts + 1; attempt <= 3; attempt += 1) {
      const physicalAttemptId = `${logicalCallId}/attempt-${attempt}`;
      const startedAt = new Date().toISOString();
      const started = Date.now();
      try {
        const response = await postCompletion(clientOptions.apiKey, request, clientOptions.fetchImpl);
        const record: AttemptRecord = {
          logicalCallId, physicalAttemptId, stage: current, scenarioId: clientOptions.scenarioId, trial: clientOptions.trial,
          startedAt, finishedAt: new Date().toISOString(), httpStatus: response.status, transient: false,
          providerError: null, reportedModel: response.model, request, responseText: response.text,
          inputTokens: response.inputTokens, outputTokens: response.outputTokens, cachedInputTokens: response.cachedInputTokens,
          usageMissing: response.usageMissing,
          estimatedCostUsd: response.cost,
          budgetChargeUsd: response.cost ?? reservation,
          budgetChargeSource: response.cost == null ? 'reservation_because_usage_missing' : 'provider_usage',
        };
        remember(clientOptions.root, record);
        sink.push(record);
        await exclusive(() => {
          const ledger = loadLedger(clientOptions.root);
          ledger.physicalAttempts += 1;
          ledger.spentUsd = Number((ledger.spentUsd + record.budgetChargeUsd).toFixed(8));
          if (response.usageMissing) ledger.missingUsage += 1;
          if (response.model && response.model !== MODEL_ID) ledger.stopped = 'model_substitution';
          saveLedger(clientOptions.root, ledger);
        });
        if (response.model && response.model !== MODEL_ID) throw new LlmProviderError('provider returned a different model');
        return { text: response.text, inputTokens: response.inputTokens, outputTokens: response.outputTokens, estimatedCostUsd: response.cost };
      } catch (error) {
        if (error instanceof BudgetStopped) throw error;
        if (readJson(attemptFile(clientOptions.root, { scenarioId: clientOptions.scenarioId, trial: clientOptions.trial, stage: current, physicalAttemptId }))) throw error;
        const status = error instanceof ProviderStatusError ? error.status : null;
        const transient = status === 429 || (status != null && status >= 500) || isTimeout(error);
        const message = redactSecrets(error instanceof Error ? error.message : 'provider_error', clientOptions.apiKey);
        lastError = message;
        const record: AttemptRecord = {
          logicalCallId, physicalAttemptId, stage: current, scenarioId: clientOptions.scenarioId, trial: clientOptions.trial,
          startedAt, finishedAt: new Date().toISOString(), httpStatus: status, transient,
          providerError: message, reportedModel: null, request, responseText: null,
          inputTokens: null, outputTokens: null, cachedInputTokens: null, usageMissing: true, estimatedCostUsd: null,
          budgetChargeUsd: 0, budgetChargeSource: 'provider_usage',
        };
        if (!successfulAttempt(clientOptions.root, logicalCallId)) remember(clientOptions.root, record);
        sink.push(record);
        await exclusive(() => {
          const ledger = loadLedger(clientOptions.root);
          ledger.physicalAttempts += 1;
          if (status === 429) ledger.concurrency = 1;
          saveLedger(clientOptions.root, ledger);
        });
        if (!transient || attempt === 3) break;
        await delay(status === 429 ? 2000 : 500);
        void started;
      }
    }
    throw new LlmProviderError(lastError);
  }
}

class ProviderStatusError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ProviderStatusError';
  }
}

function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'TimeoutError' || error.name === 'AbortError' || /timeout/i.test(error.message);
}

async function acquireSlot(root: string): Promise<void> {
  for (;;) {
    const acquired = await exclusive(() => {
      const ledger = loadLedger(root);
      if (inFlight >= ledger.concurrency) return false;
      inFlight += 1;
      return true;
    });
    if (acquired) return;
    await delay(50);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function postCompletion(apiKey: string, request: LlmCompletionRequest, fetchImpl: typeof fetch = fetch) {
  let response: Response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL_ID,
        temperature: request.temperature,
        max_tokens: request.maxOutputTokens,
        ...(request.jsonObject ? { response_format: { type: 'json_object' } } : {}),
        messages: request.messages,
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OpenAI request failed';
    throw new LlmProviderError(redactSecrets(message, apiKey));
  }
  const body = await response.json().catch(() => null) as {
    error?: { message?: string };
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
  } | null;
  if (!response.ok) {
    throw new ProviderStatusError(redactSecrets(body?.error?.message ?? `OpenAI request failed with status ${response.status}`, apiKey), response.status);
  }
  const text = body?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new LlmProviderError('OpenAI response did not include text');
  const inputTokens = readCount(body?.usage?.prompt_tokens);
  const outputTokens = readCount(body?.usage?.completion_tokens);
  const cachedInputTokens = readCount(body?.usage?.prompt_tokens_details?.cached_tokens);
  const usageMissing = inputTokens == null || outputTokens == null;
  return {
    status: response.status,
    text: redactSecrets(text, apiKey),
    model: body?.model ?? null,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    usageMissing,
    cost: usageMissing || inputTokens == null || outputTokens == null ? null : actualCost(inputTokens, cachedInputTokens ?? 0, outputTokens),
  };
}

function readCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function confirmModel(apiKey: string): Promise<{ available: boolean; status: number; id: string | null }> {
  const response = await fetch(`https://api.openai.com/v1/models/${MODEL_ID}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => null) as { id?: string } | null;
  return { available: response.ok && body?.id === MODEL_ID, status: response.status, id: body?.id ?? null };
}
