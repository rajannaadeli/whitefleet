import { prismaClient } from '../../prisma/client';

export function normalizePlatformEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function isEmailBanned(normalizedEmail: string): Promise<boolean> {
  if (!normalizedEmail) return false;
  const row = await prismaClient.platform_banned_emails.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  return Boolean(row);
}

/** Throws if the email is on the platform ban list. */
export async function assertEmailNotBanned(email: string): Promise<void> {
  const n = normalizePlatformEmail(email);
  if (!n) return;
  if (await isEmailBanned(n)) {
    throw new Error('This email is not permitted to use WhiteFleet.');
  }
}
