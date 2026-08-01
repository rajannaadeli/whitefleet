import { supabaseAdmin } from '../../supabase/admin';

export type VerifiedSupabaseAuthProfile = {
  supabaseUserId: string;
  email: string;
  firstName: string;
  lastName: string;
  /** From auth user_metadata if set during sign-up. */
  phoneE164?: string;
};

function pickName(user: {
  user_metadata?: Record<string, unknown>;
  email?: string;
}): { firstName: string; lastName: string } {
  const meta = user.user_metadata || {};
  const fn = typeof meta.first_name === 'string' ? meta.first_name : '';
  const ln = typeof meta.last_name === 'string' ? meta.last_name : '';
  if (fn || ln) {
    return { firstName: fn || 'User', lastName: ln || '' };
  }
  const local = (user.email || '').split('@')[0] || 'User';
  return { firstName: local, lastName: '' };
}

export async function fetchVerifiedSupabaseProfile(
  supabaseUserId: string,
): Promise<VerifiedSupabaseAuthProfile> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(supabaseUserId);
  if (error || !data.user) {
    throw new Error(
      error?.message
        ? `Could not load user from Supabase: ${error.message}`
        : 'User not found. Please sign in again.',
    );
  }

  const u = data.user;
  if (!u.email) {
    throw new Error('Your account has no email address. Please contact support.');
  }

  // Note: we deliberately do NOT check email_confirmed_at here.
  // Users who sign up via OTP / magic link are authenticated (the JWT proves it),
  // and the Supabase admin SDK may return null for confirmed_at even when the
  // session is valid. Blocking here causes a false 500 for legitimate users.

  const { firstName, lastName } = pickName(u);
  const phone =
    typeof u.phone === 'string' && u.phone.trim()
      ? u.phone.trim()
      : typeof u.user_metadata?.phone === 'string' && u.user_metadata.phone.trim()
        ? String(u.user_metadata.phone).trim()
        : undefined;

  return {
    supabaseUserId: u.id,
    email: u.email.trim().toLowerCase(),
    firstName,
    lastName,
    phoneE164: phone,
  };
}
