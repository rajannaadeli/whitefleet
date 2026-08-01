/**
 * Creates a Supabase Auth user + app `users` row + `platform_staff` (super_admin) for local testing.
 *
 * Default login (Whitefleet-platform sign-in):
 *   Email:    admin@whitefleet.test
 *   Password: admin1
 *
 * Supabase typically requires password length ≥ 6; "admin" (5 chars) is rejected unless you change project settings.
 * Override: PLATFORM_TEST_EMAIL, PLATFORM_TEST_PASSWORD
 *
 * Usage (from whitefleet-backend):
 *   npm run platform:seed-test-admin
 */
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");
const { PrismaClient } = require("@prisma/client");

const prismaClient = new PrismaClient();

const DEFAULT_EMAIL = "admin@whitefleet.test";
const DEFAULT_PASSWORD = "admin1";

async function findAuthUserByEmail(admin, email) {
  const target = email.toLowerCase();
  let page = 1;
  const perPage = 200;
  for (let i = 0; i < 100; i++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const found = data.users.find((u) => (u.email || "").toLowerCase() === target);
    if (found) return found;
    if (!data.users.length || data.users.length < perPage) break;
    page += 1;
  }
  return null;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  }

  const email = (process.env.PLATFORM_TEST_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
  const password = process.env.PLATFORM_TEST_PASSWORD || DEFAULT_PASSWORD;

  const supabaseAdmin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const existing = await findAuthUserByEmail(supabaseAdmin, email);
  let supabaseUserId;

  if (existing) {
    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
    });
    if (error) throw error;
    supabaseUserId = data.user.id;
    console.log("Updated existing Supabase Auth user:", email);
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    supabaseUserId = data.user.id;
    console.log("Created Supabase Auth user:", email);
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
        last_name: "Test",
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
    supabase_auth_id: supabaseUserId,
    user_id: appUser.id.toString(),
    platform_role: staff.role,
  });
  console.log("\nWhitefleet-platform sign-in:");
  console.log("  Email:   ", email);
  console.log(
    "  Password:",
    password,
    password === DEFAULT_PASSWORD ? "(default; override with PLATFORM_TEST_PASSWORD)" : "",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaClient.$disconnect();
  });
