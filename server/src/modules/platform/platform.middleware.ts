import type { NextFunction, Request, Response } from 'express';
import { prismaClient } from '../../prisma/client';

export type PlatformStaffRole = 'super_admin' | 'support';

export type PlatformRequestContext = {
  appUserId: bigint;
  supabaseUserId: string;
  role: PlatformStaffRole;
};

declare module 'express-serve-static-core' {
  interface Request {
    platform?: PlatformRequestContext;
  }
}

export async function platformAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
    });
    if (!user) {
      return res.status(403).json({ error: 'User is not provisioned in the application database' });
    }

    const staff = await prismaClient.platform_staff.findUnique({
      where: { user_id: user.id },
    });
    if (!staff) {
      return res.status(403).json({ error: 'Platform access denied' });
    }

    req.platform = {
      appUserId: user.id,
      supabaseUserId: uid,
      role: staff.role as PlatformStaffRole,
    };
    return next();
  } catch (e) {
    console.error('platformAuthMiddleware', e);
    return res.status(500).json({ error: 'Platform auth failed' });
  }
}

export function requirePlatformSuperAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (req.platform.role !== 'super_admin') {
    return res.status(403).json({ error: 'Super admin role required' });
  }
  return next();
}
