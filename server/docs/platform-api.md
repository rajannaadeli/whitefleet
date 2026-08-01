
# Platform API (`/api/platform`)

All routes require a valid Supabase Auth access token (`Authorization: Bearer <access_token>`) and a row in `platform_staff` for the mapped `users.id`.

## `GET /api/platform/me`

Returns `{ platform: { role }, user: { ... } }`.

## `GET /api/platform/companies`

Query: `registration_approval_status` (optional: `pending_review` | `approved` | `rejected`), `billing_status` (optional: `unpaid` | `active` | `suspended` | `canceled`), `exclude_pending_registration` or legacy `exclude_pending_review` (`1` / `true`), `take`, `skip`.

## `GET /api/platform/companies/:id`

Company detail with registration/billing fields, `user_details` / users, invitations, consents.

## `PATCH /api/platform/companies/:id/registration`

**Super admin only.** Body: `{ "registration_approval_status": "pending_review" | "approved" | "rejected" }`. Rejecting sets `billing_status` to `canceled`.

## `PATCH /api/platform/companies/:id/billing`

**Super admin only.** Body (any subset): `{ "billing_status", "subscription_current_period_end", "subscription_grace_until", "access_override_note" }`. Dates as ISO strings or `null` to clear.

## `GET /api/platform/audit`

**Super admin only.** Paginated audit log.

## `GET /api/platform/workers/pool`

Workers with `worker_platform_profiles.visible_to_employers = true`.

## `PATCH /api/platform/workers/:userId/visibility`

**Super admin only.** Body: `{ "visible_to_employers": boolean }`.

## `DELETE /api/platform/users/:userId`

**Super admin only.** Permanently removes the app user and their Supabase Auth user. The email address can be used again for a new signup.

## `POST /api/platform/users/:userId/ban`

**Super admin only.** Same cleanup as delete, plus adds the user’s email to `platform_banned_emails` so they cannot register or sign in again with that address.

Body (optional): `{ "reason": "string" }`.

---

## Bootstrap first platform user

The app user must exist in `users` (same email as Supabase Auth) and usually have `supabase_auth_id` set.

### Option A — script (recommended)

From `whitefleet-backend` (uses `.env` `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` for bootstrap):

```bash
npm run platform:list-users
npm run platform:add-staff -- your.email@example.com
npm run platform:add-staff -- your.email@example.com support
```

If `users` is empty but the person already exists in **Supabase Auth** (e.g. signed into the platform before company signup), create the `users` row and grant staff in one step:

```bash
npm run platform:bootstrap-staff -- your.email@example.com
npm run platform:bootstrap-staff -- your.email@example.com support
```

Avoid `npm run ... -- --list` (npm may mishandle `--list`); use `npm run platform:list-users` instead.

Second argument is optional: `super_admin` (default) or `support`.

### Option B — SQL

```sql
INSERT INTO platform_staff (user_id, role)
VALUES (1, 'super_admin');
```

Replace `1` with the correct `users.id` (bigint).
