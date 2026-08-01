require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const { prismaClient } = require("../dist/src/prisma/client.js");

async function findAuthUsersByEmail(supabaseAdmin, email) {
  const target = email.toLowerCase();
  const matches = [];
  let page = 1;
  const perPage = 200;
  for (let i = 0; i < 100; i++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    for (const u of data.users) {
      if ((u.email || "").toLowerCase() === target) matches.push(u.id);
    }
    if (!data.users.length || data.users.length < perPage) break;
    page += 1;
  }
  return matches;
}

async function deleteFromSupabaseAuth(supabaseAdmin, ids) {
  const deleted = [];
  for (const id of ids) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (error) {
      console.warn("Supabase Auth delete failed", id, error.message);
    } else {
      deleted.push(id);
    }
  }
  return deleted;
}

async function cleanupDbUser(userId) {
  const id = BigInt(userId);
  await prismaClient.$transaction([
    prismaClient.platform_staff.deleteMany({ where: { user_id: id } }),
    prismaClient.user_company_memberships.deleteMany({ where: { user_id: id } }),
    prismaClient.worker_platform_profiles.deleteMany({ where: { user_id: id } }),

    prismaClient.company_admin.deleteMany({ where: { user_id: id } }),

    prismaClient.chat_participants.deleteMany({ where: { user_id: id } }),
    prismaClient.message_reads.deleteMany({ where: { user_id: id } }),
    prismaClient.messages.deleteMany({ where: { sender_id: id } }),

    prismaClient.task_assignments.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.task_completion_logs.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.tasks.updateMany({ where: { completed_by: id }, data: { completed_by: null } }),
    prismaClient.user_attendance.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_details.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_documents.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_group.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_inventory.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_role.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.user_roster.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.users_bank_details.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.users_tax_information.updateMany({ where: { user_id: id }, data: { user_id: null } }),
    prismaClient.platform_audit_log.updateMany({ where: { actor_user_id: id }, data: { actor_user_id: null } }),

    prismaClient.attachments.deleteMany({ where: { uploaded_by: id } }),
    prismaClient.chat_rooms.updateMany({ where: { created_by: id }, data: { created_by: null } }),

    prismaClient.users.deleteMany({ where: { id } }),
  ]);
}

async function main() {
  const emailArg = process.argv[2];
  if (!emailArg) {
    throw new Error("Usage: node scripts/delete-test-user.js <email>");
  }
  const email = String(emailArg).trim().toLowerCase();

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let supabaseDeletedIds = [];
  if (url && serviceKey) {
    const supabaseAdmin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const ids = await findAuthUsersByEmail(supabaseAdmin, email);
    supabaseDeletedIds = await deleteFromSupabaseAuth(supabaseAdmin, ids);
  } else {
    console.warn("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing; skipping Supabase Auth deletion.");
  }

  const dbUsers = await prismaClient.users.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true },
  });

  for (const u of dbUsers) {
    await cleanupDbUser(u.id);
  }

  console.log({
    ok: true,
    email,
    supabase_auth_deleted_count: supabaseDeletedIds.length,
    supabase_auth_deleted_ids: supabaseDeletedIds,
    db_deleted_count: dbUsers.length,
    db_deleted_user_ids: dbUsers.map((u) => u.id.toString()),
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaClient.$disconnect();
  });
