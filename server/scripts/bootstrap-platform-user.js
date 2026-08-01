require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const { prismaClient } = require("../dist/src/prisma/client.js");

async function findAuthUserIdByEmail(supabaseAdmin, email) {
  const target = email.toLowerCase();
  let page = 1;
  const perPage = 200;
  for (let i = 0; i < 100; i++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const found = data.users.find((u) => (u.email || "").toLowerCase() === target);
    if (found) return found.id;
    if (!data.users.length || data.users.length < perPage) break;
    page += 1;
  }
  return null;
}

async function main() {
  const emailArg = process.argv[2];
  if (!emailArg) {
    throw new Error("Usage: node scripts/bootstrap-platform-user.js <email>");
  }

  const email = String(emailArg).trim().toLowerCase();
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend .env");
  }

  const supabaseAdmin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const supabaseUserId = await findAuthUserIdByEmail(supabaseAdmin, email);
  if (!supabaseUserId) {
    throw new Error(
      `No Supabase Auth user found for email: ${email}. Create the user in Supabase Auth first (sign up or Dashboard → Authentication → Users).`,
    );
  }

  let appUser = await prismaClient.users.findFirst({
    where: {
      OR: [{ supabase_auth_id: supabaseUserId }, { email: { equals: email, mode: "insensitive" } }],
    },
  });

  if (!appUser) {
    appUser = await prismaClient.users.create({
      data: {
        supabase_auth_id: supabaseUserId,
        email,
        first_name: "Platform",
        middle_name: null,
        last_name: "Admin",
        company_owner: false,
      },
    });
  } else {
    appUser = await prismaClient.users.update({
      where: { id: appUser.id },
      data: {
        supabase_auth_id: appUser.supabase_auth_id || supabaseUserId,
        email,
      },
    });
  }

  const staff = await prismaClient.platform_staff.upsert({
    where: { user_id: appUser.id },
    update: { role: "super_admin" },
    create: { user_id: appUser.id, role: "super_admin" },
  });

  console.log({
    ok: true,
    email,
    supabase_auth_id: supabaseUserId,
    user_id: appUser.id.toString(),
    staff_role: staff.role,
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
