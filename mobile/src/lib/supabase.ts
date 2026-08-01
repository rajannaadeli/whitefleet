import { createClient } from '@supabase/supabase-js';

import { env } from '@/src/lib/env';
import { secureStorage } from '@/src/lib/secure-store';

/**
 * Supabase client configured for React Native:
 * - persistSession via our chunked secure-store adapter (Keychain/Keystore)
 * - autoRefreshToken on (started/stopped by AppState; see providers/auth.tsx)
 * - detectSessionInUrl off (no web redirect flow on native)
 */
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storage: secureStorage,
    storageKey: 'wf-mobile-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
