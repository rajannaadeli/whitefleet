/**
 * One-off / maintenance: remove a company-admin user from Supabase Auth and the app DB.
 * Usage (from whitefleet-backend): npx tsx scripts/delete-company-admin-by-email.ts <email>
 */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '../.env') });

const prismaClient = new PrismaClient();

const emailArg = process.argv[2]?.trim();
if (!emailArg) {
  console.error('Usage: npx tsx scripts/delete-company-admin-by-email.ts <email>');
  process.exit(1);
}

const normalizedEmail = emailArg.toLowerCase();

async function deleteSupabaseAuthUsersByEmail(email: string): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing; skipping Supabase Auth deletion.');
    return 0;
  }

  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const target = email.toLowerCase();
  const ids: string[] = [];
  let page = 1;
  const perPage = 200;
  for (let i = 0; i < 100; i++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      console.warn('Supabase list users failed:', error.message);
      return 0;
    }
    for (const u of data.users) {
      if ((u.email || '').toLowerCase() === target) ids.push(u.id);
    }
    if (!data.users.length || data.users.length < perPage) break;
    page += 1;
  }

  let n = 0;
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (!error) {
      console.log('Deleted Supabase Auth user', id);
      n += 1;
    } else {
      console.warn('Supabase Auth DELETE failed', id, error.message);
    }
  }
  return n;
}

async function main() {
  const user = await prismaClient.users.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
  });

  if (!user) {
    console.log('No local user row for', normalizedEmail);
    await deleteSupabaseAuthUsersByEmail(normalizedEmail);
    const inv = await prismaClient.invitations.deleteMany({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    });
    if (inv.count) console.log('Deleted invitations rows:', inv.count);
    await prismaClient.$disconnect();
    return;
  }

  const details = await prismaClient.user_details.findFirst({
    where: { user_id: user.id },
  });
  const companyId = details?.company_id ?? null;

  await prismaClient.$transaction(async (tx) => {
    await tx.invitations.deleteMany({
      where: {
        OR: [
          { email: { equals: normalizedEmail, mode: 'insensitive' } },
          ...(companyId ? [{ company_id: companyId }] : []),
        ],
      },
    });

    await tx.company_admin.deleteMany({ where: { user_id: user.id } });
    await tx.user_details.deleteMany({ where: { user_id: user.id } });
    await tx.users.delete({ where: { id: user.id } });
    console.log('Deleted local user id', user.id.toString());
  });

  if (companyId) {
    try {
      await prismaClient.companies.delete({ where: { id: companyId } });
      console.log('Deleted company', companyId);
    } catch (e) {
      console.warn(
        'Could not delete company (other rows may still reference it). Remove manually if needed.',
        companyId,
      );
      console.warn(e);
    }
  }

  await deleteSupabaseAuthUsersByEmail(normalizedEmail);
  await prismaClient.$disconnect();
  console.log('Done.');
}

main().catch((e) => {
  console.error(e);
  prismaClient.$disconnect();
  process.exit(1);
});
