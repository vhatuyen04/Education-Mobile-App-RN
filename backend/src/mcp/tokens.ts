import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';

export const MCP_TOKEN_PREFIX = 'sgmcp_';
export const MCP_READ_SCOPES = ['goals:read', 'recovery:compute'] as const;
export const MCP_WRITE_SCOPE = 'recovery:write' as const;
export const MCP_SCOPES = [...MCP_READ_SCOPES, MCP_WRITE_SCOPE] as const;
export type McpScope = (typeof MCP_SCOPES)[number];
export const MCP_AUTH_KIND = 'mcp_access_token';
export const MCP_ACTIVE_TOKEN_LIMIT = 5;
export const MCP_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export class McpTokenLimitError extends Error {
  constructor() {
    super('Active MCP token limit reached');
  }
}

type TokenDb = PrismaClient | Prisma.TransactionClient;

export type IssuedMcpToken = {
  id: string;
  token: string;
  tokenPrefix: string;
  scopes: McpScope[];
  expiresAt: Date;
  createdAt: Date;
};

export type McpTokenRecord = {
  id: string;
  tokenPrefix: string;
  scopes: string[];
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function sameHash(left: string, right: string) {
  const actual = Buffer.from(left, 'hex');
  const expected = Buffer.from(right, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createMcpTokenMaterial(now = new Date()) {
  const token = MCP_TOKEN_PREFIX + randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: digest(token),
    tokenPrefix: token.slice(0, MCP_TOKEN_PREFIX.length + 6),
    expiresAt: new Date(now.getTime() + MCP_TOKEN_TTL_MS),
  };
}

export async function issueMcpToken(db: PrismaClient, userId: string, now = new Date(), includeWrite = false): Promise<IssuedMcpToken> {
  const material = createMcpTokenMaterial(now);
  const scopes: McpScope[] = includeWrite ? [...MCP_SCOPES] : [...MCP_READ_SCOPES];
  const row = await db.$transaction(async tx => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    );
    if (!locked.length) throw new Error('User not found');
    const active = await tx.mcpAccessToken.count({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
    });
    if (active >= MCP_ACTIVE_TOKEN_LIMIT) throw new McpTokenLimitError();
    return tx.mcpAccessToken.create({
      data: {
        userId,
        tokenHash: material.tokenHash,
        tokenPrefix: material.tokenPrefix,
        scopes,
        expiresAt: material.expiresAt,
      },
    });
  });
  return {
    id: row.id,
    token: material.token,
    tokenPrefix: row.tokenPrefix,
    scopes,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}

export function listMcpTokens(db: TokenDb, userId: string) {
  return db.mcpAccessToken.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, tokenPrefix: true, scopes: true, expiresAt: true, revokedAt: true, createdAt: true },
  });
}

export async function revokeMcpToken(db: TokenDb, userId: string, tokenId: string, now = new Date()) {
  const result = await db.mcpAccessToken.updateMany({
    where: { id: tokenId, userId, revokedAt: null },
    data: { revokedAt: now },
  });
  return result.count === 1;
}

export function revokeMcpTokensForUser(db: TokenDb, userId: string, now = new Date()) {
  return db.mcpAccessToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now },
  });
}

export async function resolveMcpToken(db: TokenDb, presented: string, now = new Date()) {
  if (!presented.startsWith(MCP_TOKEN_PREFIX) || presented.length > 80 || presented.includes('.')) return null;
  const tokenHash = digest(presented);
  const row = await db.mcpAccessToken.findUnique({
    where: { tokenHash },
    select: { id: true, tokenHash: true, userId: true, scopes: true, expiresAt: true, revokedAt: true },
  });
  if (!row || !sameHash(tokenHash, row.tokenHash)) return null;
  if (row.revokedAt || row.expiresAt.getTime() <= now.getTime()) return null;
  const scopes = row.scopes.filter((scope): scope is McpScope =>
    scope === 'goals:read' || scope === 'recovery:compute' || scope === MCP_WRITE_SCOPE);
  return { tokenId: row.id, userId: row.userId, scopes };
}
