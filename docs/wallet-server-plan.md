# Wallet — Server Implementation Plan (for review)

> Status: **plan, awaiting approval.** No code written yet. Target backend: `server/` (the live `whitefleet-backend`, Express + Prisma 6.19, schema-first via `prisma db push`).
> Model: **own it · grant it · read through it** (see `WHITEFLEET_V1_UNDERSTANDING.md` §5, §9, §10.5). No snapshots, no drift.

## 0. What we are NOT doing (scope guards)

- **No `worker_wallet_financials` table, no financial migration/backfill.** Financials are *already* worker-owned: `users_bank_details` + `users_tax_information` are keyed by global `user_id`, and `employee-financial-details` already reads/writes them per person. We reuse them as-is.
- **No snapshot / consent-ledger / drift tables.** The append-only `wallet_grants` row *is* the consent record; companies read live values through it.
- **No new auth/storage infra.** Reuse `requireSupabaseAuth`, `resolveCompany*`, `supabaseAdmin` + the `worker-documents` bucket.

## 1. Database (edit `prisma/schema.prisma`, then `prisma db push`)

All changes are **additive** (new tables + nullable columns) → safe on the live DB.

### 1a. New model `wallet_documents` (worker-owned documents)
```prisma
model wallet_documents {
  id                  BigInt   @id @default(autoincrement())
  user_id             BigInt
  document_library_id BigInt                       // the catalogue entry chosen
  category            String?  @db.VarChar(40)     // snapshot at save
  name                String?                        // snapshot at save
  icon                String?                        // snapshot at save
  primary_value       String?                        // masked-preview source (computed at save)
  values              Json     @default("{}")        // filled catalogue field values
  upload_storage_key  String?                        // Supabase storage path of attached file
  upload_name         String?
  created_at          DateTime  @default(now()) @db.Timestamptz(6)
  updated_at          DateTime  @default(now()) @db.Timestamptz(6)

  users            users            @relation(fields: [user_id], references: [id], onDelete: Cascade, onUpdate: NoAction)
  document_library document_library @relation(fields: [document_library_id], references: [id], onUpdate: NoAction)

  @@index([user_id])
}
```

### 1b. New model `wallet_grants` (append-only consent log)
```prisma
model wallet_grants {
  id                  BigInt    @id @default(autoincrement())
  user_id             BigInt                          // the worker (grantor)
  company_id          String    @db.Uuid             // the grantee company
  purpose             String    @db.VarChar(24)      // 'payroll' | 'document'
  ref_id              BigInt?                          // wallet_documents.id when purpose='document'
  granted_at          DateTime  @default(now()) @db.Timestamptz(6)
  revoked_at          DateTime? @db.Timestamptz(6)    // null = active
  prompt_copy_version String?   @db.VarChar(40)       // consent-copy version the worker saw
  granted_ip          String?   @db.VarChar(64)
  granted_user_agent  String?   @db.VarChar(255)

  users     users     @relation(fields: [user_id], references: [id], onDelete: Cascade, onUpdate: NoAction)
  companies companies @relation(fields: [company_id], references: [id], onDelete: Cascade, onUpdate: NoAction)

  @@index([company_id, purpose, revoked_at])
  @@index([user_id, company_id, purpose])
}
```
- **Append-only:** revoke = set `revoked_at`; re-grant after revoke = a new row. History is the audit trail.
- **One active grant per (user, company, purpose, ref):** enforced in the service (check for an active row before insert). Prisma can't express a partial unique (`WHERE revoked_at IS NULL`) declaratively; optional hardening = a raw partial unique index via `prisma db execute` later.

### 1c. `document_library` — three nullable columns (the catalogue)
```prisma
  wallet_eligible Boolean? @default(false)  // surfaces this global doc in the wallet catalogue
  wallet_category String?  @db.VarChar(40)  // identity | right-to-work | licences | certifications
  wallet_fields   Json?                      // CatalogueField[] form schema (key,label,keyboardType,required,…)
```
Plus back-relations: `wallet_documents wallet_documents[]` on `document_library`; `wallet_documents` + `wallet_grants` arrays on `users`; `wallet_grants wallet_grants[]` on `companies`.

## 2. New module `src/modules/wallet/` (mounted `app.use('/api/wallet', walletController)`)

Thin controller + `wallet.service.ts` for logic + `wallet.catalogue.ts` for field-schema types/validation/primary-value helper.

### Worker endpoints (`requireSupabaseAuth`; map uid → `users.id`)
| Method + path | Purpose |
|---|---|
| `GET /document-catalogue` | `document_library` where `wallet_eligible = true` → `{ version, categories[], catalogue[] }` (each catalogue item: id, category, name, icon, description, `fields` schema, `requiresUpload`). |
| `GET /documents` | The worker's `wallet_documents` (flat; mobile groups by category). |
| `POST /documents` | Body `{ documentLibraryId, values, upload?{ base64Data, mimeType, fileName } }`. Validate `values` against the catalogue field schema (required fields); if `requiresUpload`, file required. Upload file → `worker-documents` bucket at `user/{id}/wallet/{docLibId}/…`. Snapshot category/name/icon + compute `primary_value`. Create row. |
| `DELETE /documents/:id` | Remove (ownership-checked). Cascades any `wallet_grants` where `purpose='document'` + `ref_id=id` (revoke on delete). |
| `GET /grants` | Active grants (`revoked_at IS NULL`) + company name, shaped per purpose. Powers the Sharing centre. |
| `POST /grants/payroll` | Body `{ companyId, promptCopyVersion? }`. Require the worker to be an **active member** of that company. No-op if an active payroll grant exists. Insert grant (capture ip/ua/version). |
| `DELETE /grants/payroll/:companyId` | Set `revoked_at` on the active payroll grant. |
| `POST /grants/document/:walletDocumentId/:companyId` · `DELETE …` | Same machinery, `purpose='document'`, `ref_id=walletDocumentId`. **Ships after payroll.** |

### Company endpoint (grant-gated read; `resolveCompanyActorOrSupervisor`)
| Method + path | Purpose |
|---|---|
| `GET /shared/:userId/payroll` | Returns the worker's bank/tax/super **only if** an active payroll grant exists for `(userId, actor.companyId)`, else `{ shared: false }`. The single path by which a company sees worker financials (Employee Detail + payroll CSV consume this). |

## 3. Catalogue seed (`scripts/seed-wallet-catalogue.ts`)

The catalogue is admin-curated data the app reads but doesn't define. A seed script upserts a standard **AU wallet set** of global `document_library` rows with `wallet_eligible`, `wallet_category`, `wallet_fields`, e.g.:
- **identity:** Passport, Driver Licence, Proof of Age
- **right-to-work:** Visa / Work Rights, USI
- **licences:** White Card, Security Licence, Forklift (HRWL)
- **certifications:** First Aid, Police Check
Each with a small field schema (`number`, `expiry`, etc.) and `requiresUpload`. User curates the final list; this gives a working catalogue on day one.

## 4. Run steps (user runs against the live DB)

```bash
cd server
npx prisma db push          # additive: 2 tables + 3 nullable cols
npx prisma generate
npx tsx scripts/seed-wallet-catalogue.ts
# restart the server process (server changes need a restart — §14)
curl -s $API/api/wallet/document-catalogue -H "Authorization: Bearer <token>"   # verify
```

## 5. Files touched
- `prisma/schema.prisma` — 2 models, 3 columns, back-relations.
- `src/modules/wallet/wallet.controller.ts` — new (router).
- `src/modules/wallet/wallet.service.ts` — new (logic).
- `src/modules/wallet/wallet.catalogue.ts` — new (field-schema types, validation, primary-value helper).
- `src/app.ts` — mount `/api/wallet`.
- `scripts/seed-wallet-catalogue.ts` — new (catalogue seed).
- *(Follow-up, separate task)* client-web Employee Detail / payroll CSV → consume `GET /shared/:userId/payroll`.

## 6. Decisions to confirm before I build
1. **Multiple docs of one type?** Recommend **yes** (worker may hold two certs); `DELETE` by id. (Alt: upsert one-per-type.)
2. **Single-active-grant enforcement:** service-level check now, optional raw partial-unique index later. OK?
3. **Catalogue seed contents:** my proposed AU set above as the starting catalogue — curate now or accept and adjust later?
4. **Company read path** `GET /api/wallet/shared/:userId/payroll` shape OK, or fold into the existing `team-users/:id` Employee Detail payload instead?

## 7. Verification (per CLAUDE.md, every endpoint)
- `tsc --noEmit` clean; server boots.
- Catalogue returns the seeded set; `POST /documents` validates schema + stores file; grant → company read flips `shared:false`→ values; revoke → back to `shared:false`; non-member grant attempt rejected; ownership enforced on document delete.
- Capture real payloads into `whitefleet-mobile/api-samples` + author `src/api/types` (handoff to the mobile phase).
