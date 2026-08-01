# Wallet Documents — Server Implementation Plan (for review)

> Status: **plan, awaiting approval.** No code written yet. Backend: `server/` (Express + Prisma 6.19, schema-first `prisma db push`).
> Scope: **documents only.** Builds on the wallet foundation already shipped (tables `wallet_documents`, `wallet_grants`; `document_library` catalogue columns; `/wallet/document-catalogue`, `/wallet/documents` CRUD, `/wallet/grants/document` grant+revoke, `/wallet/shared/:userId/payroll`).
> Authoritative model: `WHITEFLEET_V1_UNDERSTANDING.md` §10.6.

## Guiding rules (from the design discussion)
- **Identity = canonical ID.** Matching is `wallet_documents.document_library_id` ⇔ a requirement's `source_global_document_id` (or its own id if global). Names never match.
- **Verification = WhiteFleet-level, AI-first.** Claude Haiku does the bulk pass; a Platform human queue handles exceptions. Trust travels with the worker.
- **Two tiers.** Canonical (catalogue-linked) docs are Wallet-shareable + verifiable once; custom (company-local) docs stay the per-company upload fallback.
- Reuse existing auth/scope (`requireSupabaseAuth`, `resolveCompanyActorOrSupervisor`), storage (`supabaseAdmin`, `worker-documents` bucket), and the fork machinery (`source_global_document_id`).

---

# PHASE 1 — the loop works, verification is real

## 1. Schema — verification fields on `wallet_documents` (`prisma db push`)
Additive, nullable → safe.
```prisma
  verification_status     String   @default("unverified") @db.VarChar(20)
  // unverified | pending | ai_verified | needs_review | verified | rejected
  verification_method     String?  @db.VarChar(10)   // 'ai' | 'human'
  verification_confidence Decimal? @db.Decimal       // 0..1 from the AI pass
  verification_notes      String?                      // reviewer/AI reason
  verified_at             DateTime? @db.Timestamptz(6)
  verified_by             String?  @db.VarChar(64)    // model id or platform staff id
  extracted_fields        Json?                        // what the AI OCR'd (audit + reviewer aid)
  @@index([verification_status])
```

## 2. Company read — `GET /api/wallet/shared/:userId/documents` (grant-gated)
Mirror of the payroll read. `resolveCompanyActorOrSupervisor` → returns the Wallet documents this worker has actively granted to the actor's company (`wallet_grants.purpose='document'`, `revoked_at IS NULL`), each with: name, category, fields, file URL, **verification badge**, and `grantedAt`. Returns `[]` when none.

## 3. Wallet↔Compliance bridge (the payoff)
Match requirements to the Wallet by canonical ID and surface it on both sides.

- **Worker side — extend `GET /my-documents`** (mobile): for each required doc, add
  - `walletCandidate`: the worker's owned Wallet doc of the same canonical type (if any, not yet shared) → powers the "Share from wallet" CTA;
  - `sharedGrant`: present if already shared to this company (with verification status).
  Canonical key = the requirement's `source_global_document_id` (fallback to its own id if the requirement row is itself global).
- **Company side — extend `GET /api/resource-center/users/:id/documents`** (client Documents tab): for each requirement add `satisfiedFromWallet` + the shared Wallet doc + its verification badge, so a requirement can show "Met from wallet — Verified ✓" instead of awaiting a siloed upload.
- Custom requirements (`source_global_document_id = null`) are untouched — legacy per-company upload.

## 4. AI verification service (Claude Haiku, first pass) — ⏸ DEFERRED
> **Not built in this pass (per decision 2026-06-25).** V1 ships **manual** verification: a new Wallet document defaults to `verification_status = 'pending'` and is cleared by the Platform human queue (§5). The AI first pass below is a later, additive enhancement — the `verification_status`/`verification_method`/`verification_confidence`/`extracted_fields` columns are already in place so adding it needs no migration.

New `src/modules/wallet/wallet-verification.ts`.
- **Dependency:** `@anthropic-ai/sdk`; env `ANTHROPIC_API_KEY`. Model: `claude-haiku-4-5-20251001` (cheapest vision-capable — ~fractions of a cent/doc).
- **Trigger:** after `POST /wallet/documents` (and on file replace). The create handler returns immediately with `verification_status='pending'`; verification runs **in the background** (fire-and-forget, then updates the row). Client refetches/polls.
- **Call:** send the document image + claimed type + claimed field values; structured prompt → JSON:
  ```json
  { "isCorrectType": true, "extractedFields": {"number":"…","expiry":"…","name":"…"},
    "matchesClaimed": true, "legible": true, "confidence": 0.0-1.0, "issues": [] }
  ```
- **Decision:**
  - `isCorrectType && matchesClaimed && confidence ≥ T` → `ai_verified` (method `ai`, store confidence + extracted_fields).
  - clearly wrong type / blank / illegible → `rejected` (reason in notes; worker re-uploads).
  - otherwise → `needs_review` (Platform queue).
- **Honesty:** this is plausibility/consistency, **not** government-registry authenticity (that's Phase 2 / future paid DVS). Badge = "WhiteFleet-checked."
- **Privacy note:** ID images are sent to the Anthropic API for analysis — document this in the worker consent copy.
- Robust to API failure (timeout/error → `needs_review`, never silently `verified`); retry-safe.

## 5. Platform human exception queue (platform module, staff-only)
- `GET /api/platform/wallet-verifications?status=needs_review` — list queue (image URL, claimed type, worker-entered values, AI `extracted_fields` + `confidence`).
- `PATCH /api/platform/wallet-verifications/:walletDocumentId` — `{ status:'verified'|'rejected', notes? }`; sets `verified_by = <staff id>`, `verified_at`, method `human`.

## 6. Fragmentation guard — server side
- `GET /api/documents/canonical-match?name=<q>` — normalized + fuzzy match against global catalogue names; returns candidate canonical types. The client calls this as the user types in "create custom."
- **Enforce on create:** the existing custom-document create rejects (or requires an explicit `allowCustom: true` override) when the name canonically matches a global type — server is the backstop behind the client UX.

## Phase 1 files
- `prisma/schema.prisma` — verification fields (+ index).
- `src/modules/wallet/wallet.controller.ts` / `wallet.service.ts` — `/shared/:id/documents`; verification status in document DTOs; trigger verification on add.
- `src/modules/wallet/wallet-verification.ts` — **new** (Anthropic call + decision).
- `src/modules/auth/auth.controller.ts` — extend `my-documents` with wallet match.
- `src/modules/resource-center/resource-center.controller.ts` — extend `users/:id/documents` with `satisfiedFromWallet`; add canonical-match + create guard (or in documents module).
- `src/modules/platform/*` — verification queue endpoints.
- `package.json` / `.env` — `@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`.

## Phase 1 run steps (you run)
```bash
cd server
npx prisma db push && npx prisma generate
npm i @anthropic-ai/sdk        # add ANTHROPIC_API_KEY to .env
# restart server
```

---

# PHASE 2 — harden & scale

1. **Platform merge/promote tooling**
   - `POST /api/platform/documents/:customId/merge-into/:globalId` — re-point `source_global_document_id`, migrate `user_documents`/wallet matches, retire the custom.
   - `POST /api/platform/documents/:customId/promote` — turn a popular custom into a global catalogue type.
2. **Government-registry authentication** (e.g. AU DVS) — real authenticity above AI plausibility; upgrades badge to "Authenticated."
3. **Lifecycle automation** — re-verify on expiry; scheduled re-checks; verification audit dashboard.
4. **(Decision-gated)** training as a portable Wallet credential — same machinery as documents, only if the product chooses it.

## Verification (per CLAUDE.md, Phase 1)
- `tsc --noEmit` clean; server boots.
- Add a doc → status `pending` → becomes `ai_verified`/`needs_review`; bad image → `rejected`.
- Grant a document → company `GET /shared/:id/documents` returns it + badge; revoke → gone.
- A required doc matching an owned Wallet type shows `walletCandidate` (worker) and, once shared, `satisfiedFromWallet` (company).
- Custom-name create is intercepted by the canonical guard.
- Capture real payloads into `whitefleet-mobile/api-samples` (mobile handoff).
