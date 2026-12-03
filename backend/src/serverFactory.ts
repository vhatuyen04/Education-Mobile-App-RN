import cors from 'cors';
import express, { Request, Response } from 'express';

import { createMcpHandler, mcpBodyError } from './mcp/http.js';
import { authRouter } from './routes/auth.js';
import { createRecoveryConfirmationPage } from './routes/recoveryConfirmationPage.js';
import { getConfig } from './utils/config.js';
import { prisma } from './utils/prisma.js';

export function createServer() {
  const config = getConfig();

  const app = express();
  app.disable('x-powered-by');
  app.use('/mcp', express.json({ limit: '64kb' }));
  app.use('/mcp', createMcpHandler(prisma));
  app.use('/mcp', mcpBodyError);
  app.use('/recovery-confirmations', express.urlencoded({ extended: false, limit: '16kb' }));
  app.use('/recovery-confirmations', createRecoveryConfirmationPage(prisma));

  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.use('/auth', authRouter);

  return { app, config };
}
