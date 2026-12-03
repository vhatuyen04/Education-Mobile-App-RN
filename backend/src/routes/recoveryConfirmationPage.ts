import type { PrismaClient } from '@prisma/client';
import type { Request, Response, Router } from 'express';
import { Router as createRouter } from 'express';

import { GoalLifecycleError } from '../goals/goalCriticalSection.js';
import {
  applyOwnedConfirmation, authenticateConfirmationOwner, BROWSER_SESSION_TTL_MS, browserSessionUserId,
  confirmationPasswordBlocked, csrfMatches, newConfirmationCsrf, openConfirmationSession, readOwnedConfirmation,
  recordConfirmationPasswordFailure, sealConfirmationSession,
} from '../mcp/confirmations.js';
import { mcpRequestAllowed } from '../mcp/http.js';
import { getConfig } from '../utils/config.js';

const COOKIE = 'sg_confirm';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

function protect(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function cookieValue(req: Request) {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function writeSession(res: Response, req: Request, userId: string | null, sessionVersion: number, secret: string) {
  const csrf = newConfirmationCsrf();
  const sealed = sealConfirmationSession({
    csrf, userId, sessionVersion, exp: Date.now() + BROWSER_SESSION_TTL_MS,
  }, secret);
  const secure = requestIsHttps(req);
  res.setHeader('Set-Cookie', COOKIE + '=' + encodeURIComponent(sealed)
    + '; HttpOnly; SameSite=Lax; Path=/recovery-confirmations; Max-Age=' + Math.floor(BROWSER_SESSION_TTL_MS / 1000)
    + (secure ? '; Secure' : ''));
  return csrf;
}

function requestIsHttps(req: Request) {
  if (req.secure) return true;
  return process.env.MCP_TRUST_PROXY === 'true' && req.headers['x-forwarded-proto'] === 'https';
}

function page(title: string, body: string) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>' +
    escapeHtml(title) + '</title><style>body{font:16px/1.45 sans-serif;margin:24px;max-width:40rem;color:#172033}button{margin-top:12px}</style></head><body>' +
    body + '</body></html>';
}

function send(res: Response, status: number, title: string, body: string) {
  protect(res);
  res.status(status).type('html').send(page(title, body));
}

function safeId(value: string) {
  return /^[a-z0-9]{8,40}$/i.test(value) ? value : '';
}

export function createRecoveryConfirmationPage(db: PrismaClient): Router {
  const router = createRouter();
  router.use((req, res, next) => {
    if (!mcpRequestAllowed(req)) {
      send(res, 403, 'SmartGoal', '<p>This confirmation page is only available from the configured SmartGoal server.</p>');
      return;
    }
    next();
  });

  router.get('/:id', async (req, res) => {
    const id = safeId(String(req.params.id));
    const secret = getConfig().jwtAccessSecret;
    if (!id) {
      send(res, 404, 'SmartGoal', '<p>This proposal link is not valid.</p>');
      return;
    }
    const session = openConfirmationSession(cookieValue(req), secret);
    const ownerId = await browserSessionUserId(db, session);
    if (!ownerId) {
      const csrf = session && !session.userId ? session.csrf : writeSession(res, req, null, 0, secret);
      send(res, 200, 'SmartGoal',
        '<h1>SmartGoal</h1><p>Sign in to review a recovery proposal. Signing in does not apply it.</p>' +
        '<form method="post" action="/recovery-confirmations/' + id + '/session">' +
        '<input type="hidden" name="csrf" value="' + escapeHtml(csrf) + '">' +
        '<p><label>Email<br><input name="email" type="email" autocomplete="username" required></label></p>' +
        '<p><label>Password<br><input name="password" type="password" autocomplete="current-password" required></label></p>' +
        '<button type="submit">Sign in</button></form>');
      return;
    }
    if (!session) {
      send(res, 403, 'SmartGoal', '<p>The sign-in form expired. Open the confirmation link again.</p>');
      return;
    }
    const proposal = await readOwnedConfirmation(db, id, ownerId, secret);
    if (!proposal || !proposal.readable) {
      send(res, 404, 'SmartGoal', '<p>No recovery proposal is available for this account.</p>');
      return;
    }
    const csrf = session.csrf;
    const items = proposal.moves.map(move => '<li>' + escapeHtml(move.stepText) + ': missed ' + escapeHtml(move.missedDate) + ', recovery ' + escapeHtml(move.recoveryDate) + '</li>').join('');
    send(res, 200, 'SmartGoal',
      '<h1>Review recovery proposal</h1><p>' + escapeHtml(proposal.goalTitle) + '</p><ul>' + items + '</ul>' +
      '<p>' + (proposal.fullRecovery ? 'This proposal covers every current eligible miss.' : 'This proposal does not cover every current eligible miss.') + '</p>' +
      '<form method="post" action="/recovery-confirmations/' + id + '/apply">' +
      '<input type="hidden" name="csrf" value="' + escapeHtml(csrf) + '">' +
      '<input type="hidden" name="confirm" value="yes">' +
      '<button type="submit">Apply to SmartGoal</button></form>');
  });

  router.post('/:id/session', async (req, res) => {
    const id = safeId(String(req.params.id));
    const secret = getConfig().jwtAccessSecret;
    const session = openConfirmationSession(cookieValue(req), secret);
    const supplied = String(req.body?.csrf ?? '');
    if (!id || !session || !csrfMatches(session.csrf, supplied)) {
      send(res, 403, 'SmartGoal', '<p>The sign-in form expired. Open the confirmation link again.</p>');
      return;
    }
    const key = (req.socket.remoteAddress ?? '') + '\n' + id;
    if (confirmationPasswordBlocked(key)) {
      send(res, 429, 'SmartGoal', '<p>Too many attempts. Try again later.</p>');
      return;
    }
    const owner = await authenticateConfirmationOwner(db, String(req.body?.email ?? ''), String(req.body?.password ?? ''));
    if (!owner) {
      recordConfirmationPasswordFailure(key);
      const csrf = writeSession(res, req, null, 0, secret);
      send(res, 401, 'SmartGoal',
        '<p>Sign-in failed.</p><form method="post" action="/recovery-confirmations/' + id + '/session">' +
        '<input type="hidden" name="csrf" value="' + escapeHtml(csrf) + '">' +
        '<p><label>Email<br><input name="email" type="email" autocomplete="username" required></label></p>' +
        '<p><label>Password<br><input name="password" type="password" autocomplete="current-password" required></label></p>' +
        '<button type="submit">Sign in</button></form>');
      return;
    }
    writeSession(res, req, owner.id, owner.sessionVersion, secret);
    protect(res);
    res.redirect(303, '/recovery-confirmations/' + id);
  });

  router.post('/:id/apply', async (req, res) => {
    const id = safeId(String(req.params.id));
    const secret = getConfig().jwtAccessSecret;
    const session = openConfirmationSession(cookieValue(req), secret);
    const ownerId = await browserSessionUserId(db, session);
    const supplied = String(req.body?.csrf ?? '');
    if (!id || !ownerId || !session || !csrfMatches(session.csrf, supplied) || req.body?.confirm !== 'yes') {
      send(res, 403, 'SmartGoal', '<p>The confirmation form expired. Open the confirmation link again.</p>');
      return;
    }
    try {
      await applyOwnedConfirmation({ db, id, userId: ownerId, secret });
      send(res, 200, 'SmartGoal', '<h1>Recovery applied</h1><p>The proposal was applied to your goal. Check the SmartGoal app again to see the updated dates.</p>');
    } catch (error) {
      const status = error instanceof GoalLifecycleError ? error.status : 409;
      send(res, status, 'SmartGoal', '<p>The recovery proposal could not be applied.</p>');
    }
  });

  return router;
}
