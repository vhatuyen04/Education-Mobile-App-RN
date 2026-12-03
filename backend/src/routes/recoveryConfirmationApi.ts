import type { PrismaClient } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod/v4';

import { GoalLifecycleError } from '../goals/goalCriticalSection.js';
import { applyOwnedConfirmation, listOwnedConfirmations } from '../mcp/confirmations.js';
import { getConfig } from '../utils/config.js';

const confirmBody = z.strictObject({ confirm: z.literal(true) });

export function createRecoveryConfirmationApi(options: {
  db: PrismaClient;
  authenticate: (req: Request) => string | null;
}) {
  const router = Router();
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
    const proposals = await listOwnedConfirmations(options.db, userId, getConfig().jwtAccessSecret);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ proposals: proposals.map(view) });
  });

  router.post('/:id/apply', async (req, res) => {
    const userId = options.authenticate(req);
    if (!userId) {
      res.status(401).json({ error: 'Invalid access token' });
      return;
    }
    if (!confirmBody.safeParse(req.body).success) {
      res.status(400).json({ error: 'Confirmation is required' });
      return;
    }
    try {
      const applied = await applyOwnedConfirmation({
        db: options.db, id: String(req.params.id), userId, secret: getConfig().jwtAccessSecret,
      });
      res.status(201).json({ moves: applied.moves });
    } catch (error) {
      if (error instanceof GoalLifecycleError) {
        res.status(error.status).json({ error: error.status === 404 ? 'Not found' : 'Recovery proposal is no longer applicable' });
        return;
      }
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (code === 'P2002' || code === 'P2034') {
        res.status(409).json({ error: 'Recovery proposal is no longer applicable' });
        return;
      }
      res.status(500).json({ error: 'Recovery proposal could not be applied' });
    }
  });

  return router;
}

function view(row: {
  id: string;
  goalId: string;
  goalTitle: string;
  expiresAt: Date;
  readable?: boolean;
  fullRecovery?: boolean;
  moves: Array<{ stepId: string; stepText: string; missedDate: string; recoveryDate: string }>;
}) {
  return {
    id: row.id,
    goalId: row.goalId,
    goalTitle: row.readable === false ? '' : row.goalTitle,
    expiresAt: row.expiresAt,
    readable: row.readable !== false,
    fullRecovery: row.fullRecovery === true,
    moves: row.readable === false ? [] : row.moves,
  };
}
