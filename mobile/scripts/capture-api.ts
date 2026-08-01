/**
 * Throwaway API-capture script.
 *
 * Signs in with CAPTURE_TEST_* via Supabase, then calls the readable Phase-0
 * endpoints with the real access token and writes each RAW response (envelope
 * included) to api-samples/<name>.json. Those samples — not assumptions — are
 * the source of truth for src/api/types.
 *
 * Run (after filling .env):
 *   npx tsx scripts/capture-api.ts
 *
 * Reads .env itself, so no env-loader flag is required. Do NOT commit
 * CAPTURE_TEST_* or the generated api-samples/*.json (both are gitignored).
 */
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES_DIR = join(ROOT, 'api-samples');

function loadEnv(): Record<string, string> {
  const out: Record<string, string> = { ...process.env } as Record<string, string>;
  try {
    const raw = readFileSync(join(ROOT, '.env'), 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {
    // no .env file — rely on process.env
  }
  return out;
}

async function main() {
  const env = loadEnv();
  const apiBase = (env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
  const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const email = env.CAPTURE_TEST_EMAIL;
  const password = env.CAPTURE_TEST_PASSWORD;

  for (const [k, v] of Object.entries({ apiBase, supabaseUrl, anonKey, email, password })) {
    if (!v) throw new Error(`Missing required env for capture: ${k}`);
  }

  const supabase = createClient(supabaseUrl!, anonKey!);
  const { data: auth, error } = await supabase.auth.signInWithPassword({ email: email!, password: password! });
  if (error || !auth.session) throw new Error(`Supabase sign-in failed: ${error?.message ?? 'no session'}`);
  const token = auth.session.access_token;
  console.log(`✓ signed in as ${email}`);

  mkdirSync(SAMPLES_DIR, { recursive: true });

  async function capture(name: string, path: string) {
    try {
      const res = await fetch(`${apiBase}${path}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      const text = await res.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      writeFileSync(join(SAMPLES_DIR, `${name}.json`), JSON.stringify(json, null, 2));

      const data = (json as { data?: unknown })?.data ?? json;
      const empty =
        data == null ||
        (Array.isArray(data) && data.length === 0) ||
        (typeof data === 'object' && Object.keys(data as object).length === 0);
      console.log(`  ${res.ok ? '✓' : '✗'} ${name} (${res.status})${empty ? '  ⚠ empty/insufficient — needs richer test data' : ''}`);
      return json as { data?: { memberships?: { companyId: string }[] } };
    } catch (e) {
      console.log(`  ✗ ${name} — ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }

  // Non-scoped first — gives us the worker's memberships to scope the rest.
  const ctx = await capture('employee-work-context', '/api/auth/employee-work-context');
  const companyId = ctx?.data?.memberships?.[0]?.companyId;

  if (!companyId) {
    console.log('\n⚠ No active company membership for this test worker. Company-scoped');
    console.log('  endpoints were skipped — accept an invite for this worker, then re-run.');
  } else {
    const q = `?companyId=${companyId}`;
    await capture('attendance-status', `/api/auth/attendance-status${q}`);
    await capture('employee-profile-details', `/api/auth/employee-profile-details${q}`);
    await capture('my-documents', `/api/auth/my-documents${q}`);
    await capture('my-compliance', `/api/auth/my-compliance${q}`);
    await capture('my-training', `/api/auth/my-training${q}`);
  }

  console.log(`\nDone. Samples written to api-samples/. Reconcile src/api/types to match.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
