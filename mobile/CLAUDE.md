# WhiteFleet Mobile — Project Guide

This file is **authoritative**. Read it fully before every task. If a request conflicts with these rules, surface the conflict instead of silently breaking a rule.

Companion docs:
- `docs/adr/0001-mobile-stack.md` — why this stack exists (read once for context).
- The WhiteFleet V1 Understanding Document — the product spec (screens, endpoints, data model). Treat it as the source of truth for *what* each screen does.

---

## What this app is

WhiteFleet Mobile is the **worker's companion app** for a workforce-management platform serving the Australian labour-hire / field-services industry. The worker is the only user of this surface. Everything the company's web app "sees about a worker" originates from an action the worker takes here: accepting an invite, clocking in (GPS), completing a task, uploading a document.

Critical product fact: **a worker is a global entity who can hold memberships in multiple companies at once** and switch between them. The app is multi-tenant from the worker's side. Never assume a single company.

The server is **already built and live**. We are building a native client against a known, fixed API. We do not design endpoints; we consume them.

---

## Stack (locked — do not substitute)

- **Expo SDK 54** (React Native, New Architecture / Fabric).
- **Expo Router** — file-based navigation.
- **NativeWind v4.1** — Tailwind for React Native. All styling via `className`.
- **React Native Reusables** — shadcn-style components, copied into the repo (we own the code).
- **TanStack Query** — all server state. No other data-fetching/state libraries.
- **Supabase Auth** (JWT) — the server validates the Supabase access token.
- **expo-secure-store** — session persistence (Keychain / Keystore).
- TypeScript everywhere. Strict mode on.

Do not add a new dependency without stating why and what it replaces.

---

## Golden rules (non-negotiable)

1. **Never invent an API response shape.** Build against the captured real payloads in `/api-samples` and the generated types in `src/api/types`. If a shape is missing, stop and capture it — do not guess.
2. **The API client auto-unwraps the server's `{ success, data }` envelope and returns the bare payload.** Consume the unwrapped value. **Never read `.data` a second time.** This was a recurring bug on the web app.
3. **Guard every list with `Array.isArray(x) ? x : []` before mapping.** Never assume an array exists.
4. **Multi-tenancy is mandatory.** Every company-scoped request carries the active company id (see Multi-tenancy below). Never hardcode a company. Never build a screen that assumes one company.
5. **Styling is tokens only.** No inline hex colors, no magic-number spacing. Use the semantic design tokens (see Design system). If a token is missing, add it to the config — don't bypass it.
6. **Every data screen ships four states: loading (skeleton), empty, error, success.** A screen with only the success case is not done. This is the line between a prototype and a product.
7. **New screens copy the established golden-template feature**, not a fresh invention. Match its data hook shape, file layout, and component structure.

---

## API contract discipline

- Base client lives in `src/api/client.ts`. It: attaches `Authorization: Bearer <supabase access_token>`, appends the active company as `?companyId=` on scoped requests (see Multi-tenancy), unwraps `{ success, data }`, and throws typed errors.
- Endpoints are wrapped as typed functions in `src/api/endpoints/*`, each returning the unwrapped payload type.
- TanStack Query hooks live in `src/features/<feature>/hooks/`. Query keys include the active company id so a company switch refetches correctly.
- Captured sample payloads: `/api-samples/<endpoint>.json`. Generated/derived types: `src/api/types/`. Keep them in sync; samples are the source of truth.

---

## Multi-tenancy (active company)

- The active company lives in a React context (`src/providers/active-company.tsx`), persisted in secure storage.
- ✅ **CONFIRMED mechanism: `?companyId=<uuid>` query param** (NOT a header). Verified against the live server (`server/src/lib/resolve-company-scope.ts` reads `req.query.companyId`, validates active membership/admin, else falls back to the most-recent company), and matches both the web client and the old mobile app. The earlier `X-Company-Id` header was only a working assumption and is **not** what the server uses.
- The API client appends `?companyId=` to every scoped request. This is isolated to ONE place — `setActiveCompanyId` / `applyCompanyScope` in `src/api/client.ts` — so the mechanism is trivial to change. Endpoint functions opt out with `{ scoped: false }` for non-scoped routes (e.g. `employee-work-context`, which returns all memberships).
- TanStack Query keys must include the active company id (see the golden hook `useAttendanceStatusQuery`).

---

## Design system

Tokens are defined in `tailwind.config.js` as semantic names (e.g. `bg-surface`, `text-primary`, `border-muted`, `bg-brand`), never raw colors in components.

These users are on job sites — often outdoors, gloved, glancing at the phone between tasks. The UI must be:
- **High-contrast and glanceable.** Legible in sunlight.
- **Large tap targets** — minimum 44pt; primary actions bigger.
- **Low text density.** One clear primary action per screen.
- **Calm and consistent.** Same spacing scale, same component shapes everywhere.

Pull *visual identity* (colors, type) from the web app's design tokens once available. Pull *interaction patterns* from real shipping field-workforce apps (Deputy, Deputy, When I Work, Sling, Homebase, Jibble) — not from generic dashboard concepts.

---

## Project structure

```
app/                      # Expo Router routes
  (auth)/                 # unauthenticated group: sign-in, sign-up
  (tabs)/                 # authenticated group: the worker shell
  _layout.tsx             # root: providers + auth gate
src/
  api/
    client.ts             # base fetch: auth header, company header, envelope unwrap
    endpoints/            # typed endpoint functions
    types/                # response types (derived from /api-samples)
  providers/              # auth, active-company, query-client
  components/ui/          # React Native Reusables (owned)
  features/<feature>/
    screens/
    hooks/                # TanStack Query hooks
    components/
  lib/                    # secure storage adapter, supabase client, helpers
api-samples/              # captured real API payloads (source of truth for shapes)
docs/adr/                 # architecture decision records
```

---

## How we work

- **Plan before you build.** For any non-trivial task, propose the file tree + key decisions + exact dependency versions first. Wait for approval, then implement.
- **Commit every working state**, with a clear message. Small, reversible commits — they make aggressive iteration safe.
- **Verify on a real device**, not just in the diff. Native feel (scroll, headers, transitions, safe areas) only shows on device.
- When unsure about a product behavior, consult the Understanding Document before guessing.

---

## DO NOT

- Do not invent API shapes, routes, or field names.
- Do not read `.data` after the client already unwrapped it.
- Do not hardcode a company, a color, or a spacing value.
- Do not ship a screen without loading / empty / error states.
- Do not add state-management or data libraries beyond TanStack Query + React context.
- Do not port any UI from the old Vite/Capacitor web-mobile app — its spec is useful, its code is not.
- Do not introduce web-only DOM assumptions (no `div`, no CSS that doesn't exist in NativeWind).