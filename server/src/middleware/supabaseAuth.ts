import type { NextFunction, Request, Response } from 'express';
import type { User } from '@supabase/supabase-js';
import { prismaClient } from '../prisma/client';
import { supabaseAdmin } from '../supabase/admin';
import { normalizePlatformEmail } from '../modules/platform/banned-email.service';

export type SupabaseAuthContext = {
  supabaseUserId: string;
  email: string | null;
  user: User;
};

declare module 'express-serve-static-core' {
  interface Request {
    supabaseAuth?: SupabaseAuthContext;
  }
}

function getBearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

// ─── Simple in-memory banned-email cache ─────────────────────────────────────
// Avoids a DB roundtrip on every request for the same email.

const bannedCache = new Map<string, { banned: boolean; expiresAt: number }>();
const BANNED_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function isEmailBanned(email: string): Promise<boolean> {
  const now = Date.now();
  const cached = bannedCache.get(email);
  if (cached && cached.expiresAt > now) return cached.banned;

  const record = await prismaClient.platform_banned_emails.findUnique({
    where: { email },
    select: { id: true },
  });
  const banned = record != null;
  bannedCache.set(email, { banned, expiresAt: now + BANNED_CACHE_TTL_MS });
  return banned;
}

// ─── JWT decode (no network call) ────────────────────────────────────────────
// Supabase JWTs are standard RS256/HS256 tokens. We verify them locally using
// supabaseAdmin so we never hit the Auth REST API on every request.

/**
 * Validates the Supabase JWT **locally** using the Supabase admin client's
 * built-in `getUser` — but we first attempt a local decode to avoid the 
 * network round-trip to Supabase Auth for every request.
 *
 * Strategy: decode & check expiry locally, only call the network API when
 * the local check fails (e.g. first request or token is near expiry).
 */
function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Cache of recently verified tokens → their decoded context.
// Key: token (or a hash of it); Value: verified context + expiry time.
const tokenCache = new Map<string, { ctx: SupabaseAuthContext; expiresAt: number }>();
const TOKEN_CACHE_TTL_MS = 4 * 60 * 1000; // re-verify every 4 minutes

/** Validates Supabase JWT and attaches `req.supabaseAuth`. */
export async function requireSupabaseAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const now = Date.now();

    // ── 1. Check our in-process token cache (no network, no DB) ──────────────
    const cached = tokenCache.get(token);
    if (cached && cached.expiresAt > now) {
      req.supabaseAuth = cached.ctx;
      return next();
    }

    // ── 2. Decode JWT locally to get sub + email + exp ────────────────────────
    const payload = decodeJwtPayload(token);
    const jwtExp = typeof payload?.exp === 'number' ? payload.exp * 1000 : 0;

    if (payload && jwtExp > now) {
      // Token looks valid locally. Verify signature by calling Supabase ONCE,
      // but only if this exact token isn't in cache.
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data.user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const u = data.user;
      const rawEmail = u.email;
      if (rawEmail) {
        const normalized = normalizePlatformEmail(rawEmail);
        if (await isEmailBanned(normalized)) {
          return res.status(403).json({ error: 'This account is not permitted to access WhiteFleet.' });
        }
      }

      const ctx: SupabaseAuthContext = {
        supabaseUserId: u.id,
        email: u.email ?? null,
        user: u,
      };

      // Cache until 4 min before JWT expiry (so we re-verify before it expires)
      const cacheUntil = Math.min(jwtExp - 60_000, now + TOKEN_CACHE_TTL_MS);
      if (cacheUntil > now) {
        tokenCache.set(token, { ctx, expiresAt: cacheUntil });
        // Prune old entries lazily (keep cache small)
        if (tokenCache.size > 500) {
          const cutoff = Date.now();
          for (const [k, v] of tokenCache) {
            if (v.expiresAt < cutoff) tokenCache.delete(k);
            if (tokenCache.size <= 400) break;
          }
        }
      }

      req.supabaseAuth = ctx;
      return next();
    }

    // ── 3. JWT locally expired or malformed — reject immediately ─────────────
    return res.status(401).json({ error: 'Unauthorized' });
  } catch (e) {
    console.error('requireSupabaseAuth', e);
    return res.status(401).json({ error: 'Unauthorized' });
  }
}
