import type { PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';

import { cursorMcpConfig, mcpServerUrl } from '../mcp/http.js';
import { issueMcpToken, listMcpTokens, McpTokenLimitError, revokeMcpToken } from '../mcp/tokens.js';

type Options = {
  db: PrismaClient;
  authenticate: (req: Request) => string | null;
  port: () => number;
  now?: () => Date;
};

function view(row: { id: string; tokenPrefix: string; scopes: string[]; expiresAt: Date; revokedAt: Date | null; createdAt: Date }) {
  return {
    id: row.id,
    tokenPrefix: row.tokenPrefix,
    scopes: row.scopes,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

export function createMcpTokenRouter(options: Options) {
  const router = Router();
  const now = options.now ?? (() => new Date());
  router.use((req, res, next) => {
    if (!options.authenticate(req)) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    next();
  });

  router.get('/', async (req, res) => {
    const userId = options.authenticate(req);
    if (!userId) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    const serverUrl = mcpServerUrl(options.port());
    const tokens = await listMcpTokens(options.db, userId);
    res.json({ serverUrl, cursorConfig: cursorMcpConfig(serverUrl), activeLimit: 5, tokens: tokens.map(view) });
  });

  router.post('/', async (req, res) => {
    const userId = options.authenticate(req);
    if (!userId) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    try {
      const issued = await issueMcpToken(options.db, userId, now());
      const serverUrl = mcpServerUrl(options.port());
      res.status(201).json({
        id: issued.id,
        token: issued.token,
        tokenPrefix: issued.tokenPrefix,
        scopes: issued.scopes,
        expiresAt: issued.expiresAt,
        createdAt: issued.createdAt,
        serverUrl,
        cursorConfig: cursorMcpConfig(serverUrl),
      });
    } catch (error) {
      if (error instanceof McpTokenLimitError) {
        res.status(409).json({ error: 'Active MCP token limit reached' });
        return;
      }
      res.status(500).json({ error: 'MCP token could not be issued' });
    }
  });

  router.delete('/:id', async (req, res) => {
    const userId = options.authenticate(req);
    if (!userId) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    const revoked = await revokeMcpToken(options.db, userId, String(req.params.id), now());
    if (!revoked) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
