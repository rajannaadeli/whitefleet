import type { PrismaClient } from '@prisma/client';

const METADATA_KEY = 'resourceGroupId';

type SyncParams = {
  groupId: string;
  companyId: string;
};

function metadataMatchesGroup(metadata: unknown, groupId: string): boolean {
  if (!metadata || typeof metadata !== 'object') return false;
  const m = metadata as Record<string, unknown>;
  return String(m[METADATA_KEY] ?? '') === groupId;
}

async function findChatRoomForResourceGroup(
  prisma: PrismaClient,
  companyId: string,
  groupId: string
): Promise<{ id: string } | null> {
  const candidates = await prisma.chat_rooms.findMany({
    where: { company_id: companyId, type: 'group' },
    select: { id: true, metadata: true },
  });
  const hit = candidates.find((r) => metadataMatchesGroup(r.metadata, groupId));
  return hit ? { id: hit.id } : null;
}

function userGroupChatRole(resourceRole: string | null | undefined): 'admin' | 'member' {
  const r = String(resourceRole ?? 'user').toLowerCase();
  if (r === 'admin' || r === 'supervisor' || r === 'accountant') return 'admin';
  return 'member';
}

/**
 * Ensures a team chat room exists for a Resource Center group and that
 * chat_participants matches: all user_group members + all company admins
 * (so company admins can see every group chat; supervisors/members only see chats they belong to).
 *
 * Leaders and members may belong to multiple Resource Center groups; `user_group` is one row per
 * (user, group). Syncing one group only replaces participants for that group's chat room — it does
 * not remove the same user from other groups' chats, so Team Chat shows one conversation per group
 * the user is in.
 */
export async function syncResourceGroupChatRoom(prisma: any, params: SyncParams): Promise<void> {
  const { groupId, companyId } = params;

  const group = await prisma.groups.findFirst({
    where: { id: groupId, company_id: companyId },
    select: { id: true, name: true },
  });
  if (!group) return;

  let room = await findChatRoomForResourceGroup(prisma, companyId, groupId);

  if (!room) {
    const created = await prisma.chat_rooms.create({
      data: {
        type: 'group',
        company_id: companyId,
        name: group.name,
        metadata: { [METADATA_KEY]: groupId, kind: 'resource_center_group' },
      },
      select: { id: true },
    });
    room = created;
  } else {
    await prisma.chat_rooms.update({
      where: { id: room.id },
      data: { name: group.name, company_id: companyId },
    });
  }

  const chatId = room!.id;

  const [memberships, adminRows] = await Promise.all([
    prisma.user_group.findMany({
      where: { group_id: groupId, user_id: { not: null } },
      select: { user_id: true, role: true },
    }),
    prisma.company_admin.findMany({
      where: { company_id: companyId, is_deleted: { not: true }, user_id: { not: null } },
      select: { user_id: true },
    }),
  ]);

  const participantMap = new Map<string, 'admin' | 'member'>();

  for (const m of memberships) {
    if (m.user_id == null) continue;
    const uid = String(m.user_id);
    participantMap.set(uid, userGroupChatRole(m.role as string | undefined));
  }

  for (const a of adminRows) {
    if (a.user_id == null) continue;
    const uid = String(a.user_id);
    participantMap.set(uid, 'admin');
  }

  const rows = Array.from(participantMap.entries()).map(([userId, role]) => ({
    chat_id: chatId,
    user_id: BigInt(userId),
    role,
    joined_at: new Date(),
  }));

  await prisma.$transaction(async (tx: any) => {
    await tx.chat_participants.deleteMany({ where: { chat_id: chatId } });
    if (rows.length > 0) {
      await tx.chat_participants.createMany({ data: rows });
    }
  });
}

export async function deleteResourceGroupChatRoom(prisma: any, params: SyncParams): Promise<void> {
  const { groupId, companyId } = params;
  const room = await findChatRoomForResourceGroup(prisma, companyId, groupId);
  if (room) {
    await prisma.chat_rooms.delete({ where: { id: room.id } });
  }
}
