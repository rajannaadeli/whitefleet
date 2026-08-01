# WhiteFleet Mobile

The native worker-companion app for the WhiteFleet workforce-management platform
(Expo SDK 54, React Native New Architecture, Expo Router, NativeWind v4,
TanStack Query, Supabase Auth). A worker is a **global** entity who can hold
memberships in **multiple companies** and switch between them.

> `CLAUDE.md` is the authoritative project guide — read it before contributing.
> `docs/adr/0001-mobile-stack.md` explains why this stack exists.

## Phase 0 (this milestone)

Foundation only: design tokens, owned UI primitives, Supabase auth with a
persistent **chunked** secure session, the API client (envelope unwrap +
`?companyId=` scoping), TanStack Query with the golden four-state data pattern,
active-company multi-tenancy, and a fully navigable, polished app shell. Feature
content (real Schedule/Tasks/GPS clock-in/uploads) comes in later phases.

## Prerequisites

- Node **20 or 22 LTS** recommended (newer majors may upset Metro/installs).
- The **Expo Go** app on a physical iOS/Android device, or a simulator.

## Setup

```bash
npm install
cp .env.example .env   # then fill in the values
```

`.env` (only `EXPO_PUBLIC_*` is exposed to the app):

| var | meaning |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | live server host, **without** a trailing `/api` |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `CAPTURE_TEST_EMAIL` / `CAPTURE_TEST_PASSWORD` | temporary, capture script only |

## Run on a device

```bash
npm start
```

Scan the QR code with Expo Go (or press `i` / `a` for a simulator). Sign in with
a real worker account; the session persists across an app restart and refreshes
on foreground.

## Capture the real API contract

The captured payloads in `api-samples/` are the source of truth for
`src/api/types`. Fill `CAPTURE_TEST_*` in `.env`, then:

```bash
npm run capture        # = npx tsx scripts/capture-api.ts
```

It signs in, hits the Phase-0 GET endpoints, and writes raw responses to
`api-samples/*.json` (gitignored). It logs any endpoint that returned empty —
those need richer test data. Delete `CAPTURE_TEST_*` afterwards.

## Project layout

```
app/          Expo Router routes — (auth) group, (tabs) shell, (more) stack
src/api/      client.ts (the one place company scope is applied), endpoints, types
src/providers auth, active-company, query-client
src/components ui/ (owned primitives) + shared loading/empty/error states
src/features  per-feature screens/hooks/components — copy features/home as the template
src/lib       env, chunked secure-store adapter, supabase client, theme bridge
```

## Conventions (see CLAUDE.md for the full list)

- The API client returns the **unwrapped** payload — never read `.data` again.
- Guard every list with `Array.isArray(x) ? x : []`.
- Every data screen ships **loading / empty / error / success** — copy
  `src/features/home/screens/home-screen.tsx`.
- Styling is **tokens only** (edit `global.css` to reskin); company scope is
  **`?companyId=`** (verified against the live server).

## Useful scripts

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint + prettier check
npm run format      # autofix
```
