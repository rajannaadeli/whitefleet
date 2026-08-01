import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { assertCompanyAdmin } from '../auth/auth.service';
import { resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';
import {
  createCompanyOperationsPost,
  deleteCompanyOperationsPost,
  listCompanyOperationsPostsForAdmin,
  listEmployeeOperationsPosts,
} from './operations-posts.service';

const router = Router();

/** Mobile + any signed-in user: global + posts for companies they belong to (optional company filter). */
router.get('/employee-posts', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) {
      return res.status(403).json({ success: false, error: 'User is not provisioned' });
    }
    const companyId =
      typeof req.query.companyId === 'string' && req.query.companyId.trim()
        ? req.query.companyId.trim()
        : undefined;
    const take = Math.min(Number(req.query.take) || 50, 100);
    const data = await listEmployeeOperationsPosts({
      userId: user.id,
      companyId: companyId ?? null,
      take,
    });
    return res.status(200).json({ success: true, data });
  } catch (e) {
    console.error('GET /auth/employee-posts', e);
    return res.status(500).json({ success: false, error: 'Failed to load posts' });
  }
});

/** Company dashboard: list posts for the current company (admin only). */
router.get('/company-operations-posts', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    await assertCompanyAdmin(actor.email, actor.companyId);
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const result = await listCompanyOperationsPostsForAdmin(actor.companyId, { take, skip });
    return res.status(200).json({ success: true, data: result });
  } catch (e) {
    const msg = stringifyError(e);
    const status =
      msg === 'Unauthorized' || msg === 'Invalid or unauthorized company scope' || msg === 'No company scope found'
        ? 401
        : msg.includes('Only company admins')
          ? 403
          : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/** Company dashboard: create a post to all members of this company (admin only). */
router.post('/company-operations-posts', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    await assertCompanyAdmin(actor.email, actor.companyId);
    const body = req.body as { title?: string; body?: string; category?: string };
    const data = await createCompanyOperationsPost({
      companyId: actor.companyId,
      authorId: actor.userId,
      title: String(body.title ?? ''),
      body: String(body.body ?? ''),
      category: body.category,
    });
    return res.status(201).json({ success: true, data });
  } catch (e) {
    const msg = stringifyError(e);
    const status =
      msg === 'Unauthorized' || msg === 'Invalid or unauthorized company scope' || msg === 'No company scope found'
        ? 401
        : msg.includes('Only company admins')
          ? 403
          : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/** Delete a company operations post (author or company admin). */
router.delete('/company-operations-posts/:postId', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    const email = req.supabaseAuth?.email?.toLowerCase() ?? '';
    if (!uid || !email) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) {
      return res.status(403).json({ success: false, error: 'User is not provisioned' });
    }
    const postId = typeof req.params.postId === 'string' ? req.params.postId.trim() : '';
    if (!postId) {
      return res.status(400).json({ success: false, error: 'Missing post id' });
    }
    await deleteCompanyOperationsPost({ postId, userId: user.id, email });
    return res.status(204).send();
  } catch (e) {
    const msg = stringifyError(e);
    const status =
      msg === 'Post not found or cannot be deleted here'
        ? 404
        : msg.includes('Only company admins')
          ? 403
          : msg === 'Authenticated user does not exist in app database'
            ? 403
            : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

export const operationsPostsRouter = router;
