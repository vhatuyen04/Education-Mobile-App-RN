import type { PrismaClient } from '@prisma/client';
import { Server, specTypeSchemas } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport, localhostHostValidation, localhostOriginValidation } from '@modelcontextprotocol/node';
import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';

import { recoveryCardHtml, recoveryCardResource, RECOVERY_CARD_MIME, RECOVERY_CARD_URI } from './card.js';
import { createProductTools } from './tools.js';
import { resolveMcpToken } from './tokens.js';
import { getConfig } from '../utils/config.js';

const validateLocalHost = localhostHostValidation();
const validateLocalOrigin = localhostOriginValidation();

export function isLoopbackAddress(address: string | undefined) {
  if (!address) return false;
  const normalized = address.startsWith('::ffff:') ? address.slice(7) : address;
  return normalized === '127.0.0.1' || normalized === '::1';
}

export function mcpPublicOrigin() {
  if (process.env.MCP_ALLOW_PUBLIC !== 'true') return null;
  const raw = process.env.MCP_PUBLIC_ORIGIN?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    return url;
  } catch {
    return null;
  }
}

export function mcpServerUrl(port: number) {
  const configured = process.env.MCP_PUBLIC_BASE_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      const loopback = isLoopbackAddress(url.hostname) || url.hostname === 'localhost';
      if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) return url.origin + '/mcp';
    } catch {
      // Ignore an unusable display URL and keep the loopback default.
    }
  }
  return 'http://127.0.0.1:' + port + '/mcp';
}

export function cursorMcpConfig(serverUrl: string) {
  return JSON.stringify({
    mcpServers: {
      smartgoal: {
        url: serverUrl,
        headers: { Authorization: 'Bearer ${env:SMARTGOAL_MCP_TOKEN}' },
      },
    },
  }, null, 2);
}

function reject(res: Response, status: number, message: string) {
  if (res.headersSent) return;
  res.removeHeader('WWW-Authenticate');
  res.status(status).type('application/json').send(JSON.stringify({
    jsonrpc: '2.0', error: { code: status === 401 ? -32001 : -32000, message }, id: null,
  }));
}

function headerText(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.join(',') : value;
}

function loopbackHostname(value: string) {
  return value === 'localhost' || value === '127.0.0.1' || value === '::1';
}

export function mcpRequestAllowed(req: Request) {
  const published = mcpPublicOrigin();
  if (!published) {
    if (!isLoopbackAddress(req.socket?.remoteAddress)) return false;
    const host = req.headers.host?.split(':')[0]?.replace(/^\[|\]$/g, '') ?? '';
    if (!loopbackHostname(host)) return false;
    const origin = headerText(req.headers.origin);
    // Referrer-Policy: no-referrer makes a browser send "Origin: null" on a same-origin form POST.
    if (!origin) return true;
    if (origin === 'null') return headerText(req.headers['sec-fetch-site']) === 'same-origin';
    try {
      return loopbackHostname(new URL(origin).hostname);
    } catch {
      return false;
    }
  }
  return requestIsSecure(req) && req.headers.host?.split(':')[0] === published.hostname;
}

export function confirmationOrigin(req: Request) {
  const published = mcpPublicOrigin();
  if (published) return published.origin;
  const host = req.headers.host ?? '';
  const name = host.split(':')[0]?.replace(/^\[|\]$/g, '');
  if (name === '127.0.0.1' || name === 'localhost' || name === '::1') return 'http://' + host;
  return 'http://127.0.0.1:' + getConfig().port;
}

function requestIsSecure(req: Request) {
  if (req.secure) return true;
  return process.env.MCP_TRUST_PROXY === 'true' && req.headers['x-forwarded-proto'] === 'https';
}

export function createMcpHandler(db: PrismaClient, now: () => Date = () => new Date()): RequestHandler {
  const tools = createProductTools(db, now);
  const listing = specTypeSchemas.ListToolsResult['~standard'].validate({ tools: tools.toolDefinitions });
  if (listing.issues) throw new Error('Invalid tool definitions: ' + JSON.stringify(listing.issues));
  const resources = specTypeSchemas.ListResourcesResult['~standard'].validate({ resources: [recoveryCardResource] });
  if (resources.issues) throw new Error('Invalid MCP resources: ' + JSON.stringify(resources.issues));
  const card = specTypeSchemas.ReadResourceResult['~standard'].validate({
    contents: [{ uri: RECOVERY_CARD_URI, mimeType: RECOVERY_CARD_MIME, text: recoveryCardHtml }],
  });
  if (card.issues) throw new Error('Invalid MCP card: ' + JSON.stringify(card.issues));
  return async (req, res) => {
    const remote = req.socket?.remoteAddress;
    const published = mcpPublicOrigin();
    if (!published && !isLoopbackAddress(remote)) {
      reject(res, 403, 'Local MCP connections must come from this computer.');
      return;
    }
    if (!published) {
      if (!validateLocalHost(req, res)) return;
      if (!validateLocalOrigin(req, res)) return;
    } else if (!requestIsSecure(req) || req.headers.host?.split(':')[0] !== published.hostname) {
      reject(res, 403, 'MCP public access requires the configured HTTPS origin.');
      return;
    }
    const header = req.header('authorization');
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    const access = match ? await resolveMcpToken(db, match[1], now()) : null;
    if (!access) {
      reject(res, 401, 'Invalid access token');
      return;
    }
    if (req.method === 'GET' || req.method === 'DELETE') {
      res.removeHeader('WWW-Authenticate');
      res.status(405).end();
      return;
    }
    if (req.method !== 'POST') {
      res.removeHeader('WWW-Authenticate');
      res.status(405).end();
      return;
    }

    const server = new Server({ name: 'smartgoal', version: '1.0.0' }, { capabilities: { tools: {}, resources: {} } });
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const origin = confirmationOrigin(req);
    server.setRequestHandler('resources/list', () => resources.value);
    server.setRequestHandler('resources/read', request => {
      if (request.params.uri !== RECOVERY_CARD_URI) throw new Error('Resource not found.');
      return card.value;
    });
    server.setRequestHandler('tools/list', () => listing.value);
    server.setRequestHandler('tools/call', async request => {
      const result = await tools.dispatch(access, String(request.params.name), request.params.arguments, origin);
      return { isError: !result.ok, content: [{ type: 'text', text: JSON.stringify(result) }] };
    });
    let closed = false;
    const finish = async () => {
      if (closed) return;
      closed = true;
      await Promise.allSettled([transport.close(), server.close()]);
    };
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      reject(res, 500, 'MCP request failed');
    } finally {
      await finish();
    }
  };
}

export const mcpBodyError: ErrorRequestHandler = (error, _req, res, next) => {
  const tooLarge = error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large';
  if (tooLarge) {
    reject(res, 413, 'Request body is too large');
    return;
  }
  if (error instanceof SyntaxError) {
    reject(res, 400, 'Invalid JSON');
    return;
  }
  next(error);
};
