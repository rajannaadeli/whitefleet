function parseAllowlist(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 5001),
  DATABASE_URL: process.env.DATABASE_URL || '',
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  /** Comma-separated list of allowed CORS origins. Empty = allow all (development default). */
  CORS_ALLOWED_ORIGINS: parseAllowlist(process.env.CORS_ALLOWED_ORIGINS),
  /** Gmail SMTP credentials for transactional email */
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'WhiteFleet <no-reply@whitefleet.com.au>',
  /** Base URL of the mobile/worker app — used in invitation email links */
  MOBILE_APP_URL: process.env.MOBILE_APP_URL || 'http://localhost:3002',
};
