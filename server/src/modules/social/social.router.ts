import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';
import { assertCompanyAdmin } from '../auth/auth.service';

const router = Router();

// ─── GET /api/social/channels ─────────────────────────────────────────────────
// List all chat rooms the current user participates in for this company

router.get('/channels', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);

    // Get rooms the user is a participant in for this company
    const participations = await prismaClient.chat_participants.findMany({
      where: { user_id: actor.userId },
      select: { chat_id: true },
    });
    const chatIds = participations.map((p) => p.chat_id);

    const rooms = await prismaClient.chat_rooms.findMany({
      where: {
        company_id: actor.companyId,
        ...(chatIds.length > 0 ? { id: { in: chatIds } } : { id: '' }), // no results if not in any room
      },
      select: {
        id: true,
        name: true,
        type: true,
        metadata: true,
        created_at: true,
        messages: {
          orderBy: { created_at: 'desc' },
          take: 1,
          select: {
            id: true,
            content: true,
            created_at: true,
            sender_id: true,
          },
        },
        chat_participants: {
          select: {
            user_id: true,
            role: true,
            users: {
              select: { first_name: true, last_name: true, email: true },
            },
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const data = rooms.map((r) => {
      const lastMsg = r.messages[0] ?? null;
      const memberCount = r.chat_participants.length;
      return {
        id: r.id,
        name: r.name ?? 'Unnamed channel',
        type: r.type ?? 'group',
        lastMessage: lastMsg?.content ?? null,
        lastMessageAt: lastMsg?.created_at?.toISOString() ?? null,
        memberCount,
        unreadCount: 0, // TODO: implement read receipts
        members: r.chat_participants.map((p) => ({
          userId: String(p.user_id),
          role: p.role,
          name: [p.users?.first_name, p.users?.last_name].filter(Boolean).join(' ') || p.users?.email || 'Unknown',
        })),
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── GET /api/social/channels/:id/messages ────────────────────────────────────
// Get messages in a chat room (paginated, newest first)

router.get('/channels/:id/messages', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const chatId = String(req.params.id);
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);

    // Verify user is a participant
    const participant = await prismaClient.chat_participants.findFirst({
      where: { chat_id: chatId, user_id: actor.userId },
    });
    if (!participant) {
      return res.status(403).json({ success: false, error: 'You are not a member of this channel' });
    }

    const messages = await prismaClient.messages.findMany({
      where: { chat_id: chatId },
      orderBy: { created_at: 'desc' },
      take,
      skip,
      select: {
        id: true,
        content: true,
        created_at: true,
        sender_id: true,
        users_messages_sender_idTousers: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            user_details: {
              where: { company_id: actor.companyId },
              select: { profile_photo: true },
              take: 1,
            },
          },
        },
      },
    });

    const data = messages.reverse().map((m) => {
      const u = m.users_messages_sender_idTousers;
      return {
        id: String(m.id),
        content: m.content ?? '',
        createdAt: m.created_at?.toISOString() ?? null,
        isMine: m.sender_id === actor.userId,
        sender: {
          id: String(u?.id ?? m.sender_id),
          name: [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.email || 'Unknown',
          email: u?.email ?? null,
          profilePhoto: u?.user_details?.[0]?.profile_photo ?? null,
        },
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── POST /api/social/channels/:id/messages ───────────────────────────────────
// Send a message to a chat room

router.post('/channels/:id/messages', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const chatId = String(req.params.id);
    const content = String(req.body.content ?? '').trim();

    if (!content) {
      return res.status(400).json({ success: false, error: 'Message content is required' });
    }
    if (content.length > 4000) {
      return res.status(400).json({ success: false, error: 'Message too long (max 4000 chars)' });
    }

    // Verify user is a participant
    const participant = await prismaClient.chat_participants.findFirst({
      where: { chat_id: chatId, user_id: actor.userId },
    });
    if (!participant) {
      return res.status(403).json({ success: false, error: 'You are not a member of this channel' });
    }

    const message = await prismaClient.messages.create({
      data: {
        chat_id: chatId,
        sender_id: actor.userId,
        content,
        type: 'text',
      },
      select: {
        id: true,
        content: true,
        created_at: true,
        sender_id: true,
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: String(message.id),
        content: message.content ?? '',
        createdAt: message.created_at?.toISOString() ?? null,
        isMine: true,
        sender: { id: String(actor.userId), name: 'You', email: null, profilePhoto: null },
      },
    });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── POST /api/social/channels ────────────────────────────────────────────────
// Create a new company-wide channel (admin only)

router.post('/channels', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const actorUser = await prismaClient.users.findFirst({ where: { id: actor.userId }, select: { email: true } });
    if (!actorUser?.email) return res.status(401).json({ success: false, error: 'Unauthorized' });
    await assertCompanyAdmin(actorUser.email, actor.companyId);

    const name = String(req.body.name ?? '').trim();
    const description = String(req.body.description ?? '').trim() || null;
    if (!name) return res.status(400).json({ success: false, error: 'Channel name is required' });

    const room = await prismaClient.chat_rooms.create({
      data: {
        company_id: actor.companyId,
        name,
        type: 'group',
        created_by: actor.userId,
        metadata: { description, kind: 'company_channel' },
      },
      select: { id: true, name: true, type: true },
    });

    // Auto-add creator as admin participant
    await prismaClient.chat_participants.create({
      data: {
        chat_id: room.id,
        user_id: actor.userId,
        role: 'admin',
        joined_at: new Date(),
      },
    });

    return res.status(201).json({ success: true, data: { id: room.id, name: room.name, type: room.type } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

export const socialRouter = router;
