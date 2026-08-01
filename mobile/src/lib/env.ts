/**
 * Typed access to the public env. Expo inlines EXPO_PUBLIC_* at build time, so
 * these must be referenced as static `process.env.EXPO_PUBLIC_*` members.
 */
function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env and fill it in, then restart the dev server.`,
    );
  }
  return value;
}

export const env = {
  /** server host, WITHOUT trailing /api */
  apiBaseUrl: required(process.env.EXPO_PUBLIC_API_BASE_URL, 'EXPO_PUBLIC_API_BASE_URL').replace(/\/$/, ''),
  supabaseUrl: required(process.env.EXPO_PUBLIC_SUPABASE_URL, 'EXPO_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: required(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, 'EXPO_PUBLIC_SUPABASE_ANON_KEY'),
};
