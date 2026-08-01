# WhiteFleet Mobile — Wallet System Implementation Plan (for review)

> Status: **plan, awaiting approval.** No code yet. Target: `whitefleet-mobile/` (Expo SDK 54, Expo Router, NativeWind v4, React Native Reusables, TanStack Query, Supabase Auth).
> Authoritative model: `WHITEFLEET_V1_UNDERSTANDING.md` §2, §5, §9, §10.5–§10.6. Server contract: already built & live (see §3).
> This is the worker-facing half of the business model — the largest feature in the app. It will be built in phases (§13), but this plan covers the whole thing.

---

## 1. Vision & principles

The wallet is **the worker's own data, carried once and shared by consent.** On mobile it must feel like the worker *owns* it — calm, in control, never surprised by who sees what.

The mental model we present to the worker — **three verbs**:
1. **Hold** — "These are my documents and details. They're mine, they follow me."
2. **Share** — "Company X needs this to pay me / put me on site. I choose to share it."
3. **Take back** — "I can revoke any company, any time, instantly."

Design principles (consistent with the rest of the app — iOS-clean, field-ready):
- **Glanceable & high-contrast.** A gloved worker on-site reads status in one look: Verified ✓, Pending, Shared with 2, Action needed.
- **One clear primary action per screen.** Add a document. Share with this company. Save.
- **Calm, grouped, iOS-style lists.** Same spacing scale, same card shapes, semantic tokens only.
- **Consent is explicit and legible.** Sharing is never silent; revoking is one tap with a clear consequence.
- **Four states everywhere** — loading (skeleton), empty, error (retry), success.
- **Sensitive data is protected** — TFN/account numbers masked by default, revealed deliberately.
- **Sheets for focused decisions** (`@gorhom/bottom-sheet`), full screens for browsing/editing. Haptics on every commit.

---

## 2. Information architecture & navigation

The wallet is a first-class area, reached from **More → Wallet**, with action prompts surfaced on **Today**. Two document concepts stay distinct (per §10.6):
- **Wallet documents** (owned, global) → live in the Wallet.
- **Compliance documents** (what a company requires) → live in the Compliance screen, now bridged to the wallet.

Routes (Expo Router, nested stack):
```
app/(more)/wallet/
  _layout.tsx              # stack header, instant nav (animation: 'none')
  index.tsx                # Wallet hub
  personal.tsx             # Personal details (view/edit)
  bank.tsx                 # Bank details (view/edit)
  tax-super.tsx            # Tax & Super (view/edit)
  documents.tsx            # Owned documents & licences (list)
  add-document.tsx         # Catalogue → fill → upload (multi-step)
  sharing.tsx              # Sharing centre (all companies)
  sharing/[companyId].tsx  # Manage one company's access
```
Plus:
- **More menu** gets a prominent **Wallet** row (hero-styled, since it's the core asset).
- **Today** surfaces wallet *prompts* (e.g. "Acme needs your Driver Licence — share it", "1 document expiring"). These deep-link into the wallet.
- **Compliance screen** (existing `(more)/compliance`) gains the **share-from-wallet bridge** (§4.9).

Consent prompts and the per-document share picker are **bottom sheets**, not routes — they're quick decisions over the current context.

---

## 3. Server contract (already built — consume, don't reinvent)

All of these exist and are live. **Scoping is the critical detail:** wallet data is worker-global, so these calls must use `scoped: false` in `apiRequest` (do NOT append `?companyId=`). Only the compliance bridge (`my-documents`) is company-scoped.

| Concern | Endpoint | Scoped? |
|---|---|---|
| Catalogue | `GET /api/wallet/document-catalogue` → `{ version, categories[], catalogue[] }` | `false` |
| Owned docs (list) | `GET /api/wallet/documents` → `WalletDocument[]` | `false` |
| Add doc | `POST /api/wallet/documents` `{ documentLibraryId, values, upload?{base64Data,mimeType,fileName} }` | `false` |
| Remove doc | `DELETE /api/wallet/documents/:id` | `false` |
| Grants (list) | `GET /api/wallet/grants` → `Grant[]` | `false` |
| Share payroll | `POST /api/wallet/grants/payroll` `{ companyId, promptCopyVersion? }` | `false` |
| Revoke payroll | `DELETE /api/wallet/grants/payroll/:companyId` | `false` |
| Share document | `POST /api/wallet/grants/document/:walletDocumentId/:companyId` `{ promptCopyVersion? }` | `false` |
| Revoke document | `DELETE /api/wallet/grants/document/:walletDocumentId/:companyId` | `false` |
| Personal details | `GET/PATCH /api/auth/employee-profile-details` | `false` |
| Bank / Tax / Super | `GET/PATCH /api/auth/employee-financial-details` | `false` |
| **Compliance bridge** | `GET /api/auth/my-documents` → each item carries `walletMatch:{ candidate, shared }` | **`true`** (companyId) |

Response shapes (from the server DTOs):
- **CatalogueItem**: `{ id, category, name, description, icon, fields: CatalogueField[], requiresUpload }`; `CatalogueField = { key, label, placeholder?, keyboardType?, autoCapitalize?, maxLength?, required?, type?('text'|'date') }`.
- **WalletDocument**: `{ id, documentLibraryId, category, name, icon, primaryValue, values, uploadName, uploadUrl, verificationStatus('pending'|'verified'|'rejected'), verifiedAt, addedAt, updatedAt }`.
- **Grant**: `{ id, companyId, companyName, purpose('payroll'|'document'), refId, grantedAt }`.
- **FinancialDetails**: `{ bank:{accountName,bsb,accountNumber,bankName}, tax:{tfn,verified,verifiedDate}, superDetails:{fundName,memberNumber,usi,verified} }`.

> Verification is **manual** in V1: a new document is `pending` until WhiteFleet (Platform) marks it `verified`/`rejected`. The mobile UI reflects that honestly; the AI auto-verify path is a later, additive enhancement and changes nothing on mobile.

---

## 4. Screens (each: purpose · states · UI · interactions · data)

### 4.1 Wallet hub — `wallet/index.tsx`
**Purpose:** the worker's home for owned data + a readiness snapshot.
- **Header:** "Wallet" · subtitle "Your details and documents — owned by you, shared on your terms."
- **Action prompts band** (only when relevant): "Acme needs your Driver Licence → Share", "1 document expiring in 12 days", "Police Check rejected — replace". Tapping deep-links to the right place. Sourced from the compliance bridge + wallet docs.
- **Section cards** (large tap targets, glanceable status):
  - **Documents & licences** → "8 saved · 5 verified · 1 pending" → `documents.tsx`
  - **Personal details** → "Complete / Add your details" → `personal.tsx`
  - **Bank details** → "Added / Not added" (masked) → `bank.tsx`
  - **Tax & Super** → "Added / Not added" → `tax-super.tsx`
  - **Sharing** → "Shared with 2 companies" → `sharing.tsx`
- **States:** loading (skeleton cards), success. (No empty — sections always present.) Error → inline retry on the prompts band only.
- **Data:** `useWalletDocuments()`, `useGrants()`, `useFinancialDetails()`, `useProfileDetails()`, plus active-company `useMyDocuments()` for prompts.

### 4.2 Personal details — `wallet/personal.tsx`
**Purpose:** view/edit the worker's own profile (name, contact, address, DOB, emergency contact).
- **View mode:** iOS grouped read rows. **Edit mode:** same rows become inputs; one primary "Save".
- **States:** loading (field skeletons), empty (prompt to add), error (retry), success.
- **Data:** `useProfileDetails()` + `useUpdateProfileDetails()` → `PATCH employee-profile-details` (scoped:false) → invalidate `['wallet','profile']`.

### 4.3 Bank details — `wallet/bank.tsx`
- Account name, BSB, account number, bank name. **Account number masked** in view (•••• 1234), reveal on tap.
- Edit form with AU-appropriate inputs (BSB numeric, 6 digits; account number numeric). Save → PATCH (bank subset).
- States as above. Note inline: "Shared only with companies you authorise in Sharing."
- **Data:** `useFinancialDetails()` + `useUpdateFinancialDetails()` (bank) → invalidate `['wallet','financial']`.

### 4.4 Tax & Super — `wallet/tax-super.tsx`
- TFN (masked), ABN, super fund name, member number, USI. Reassurance copy on TFN handling.
- Same view/edit pattern. **Data:** same `employee-financial-details` (tax/super subset).

### 4.5 Documents & licences (owned) — `wallet/documents.tsx`
**Purpose:** the worker's owned document vault.
- **List grouped by category** (Identity · Right to work · Licences · Certifications), each row:
  - category icon, name, masked `primaryValue`, expiry (from `values.expiry`, with **expiring/expired** chips computed client-side), and a **verification badge** (Pending review / Verified ✓ / Rejected).
- **Primary action:** "+ Add document" (header button) → `add-document.tsx`.
- **Tap a row** → **document detail sheet** (§4.7).
- **States:** loading (skeleton rows), **empty** (onboarding: "Add your licences and certificates once — share them with any company"), error (retry), success.
- **Data:** `useWalletDocuments()`; sort by status priority (rejected/expiring first), then category.

### 4.6 Add document flow — `wallet/add-document.tsx`
**Purpose:** add an owned document from the catalogue. Search-first (mirrors the client/platform UX so the whole product feels consistent).
- **Step 1 — Pick type:** search box over the catalogue (client-side filter of `document-catalogue`, grouped by category). Each result → tap to select. *(Catalogue is small; client-side search is instant. No custom-create on mobile — workers pick canonical types only.)*
- **Step 2 — Fill fields:** dynamic form rendered from the selected item's `fields[]` (text/date/numeric per `keyboardType`/`type`, required validation). Expiry as a date picker when a `date` field exists.
- **Step 3 — Attach file** (if `requiresUpload`): **camera / photo library / file (PDF)** via `expo-image-picker` + `expo-document-picker`; preview the chosen file; read to base64 (`expo-file-system`); enforce ≤10 MB and allowed types **before** upload.
- **Submit:** `POST /wallet/documents` → returns `pending`. Success screen: "Submitted — WhiteFleet will verify it shortly." Haptic success.
- **States:** catalogue loading/empty/error; per-step validation; upload progress; submit error (size/type/network) inline with retry.
- **Data:** `useCatalogue()`, `useAddWalletDocument()` → invalidate `['wallet','documents']` and `['my-documents', companyId]` (so the compliance bridge updates).

### 4.7 Document detail (sheet)
Opened from the documents list. Shows: name, category, all field values (sensitive masked), expiry, the uploaded file (open `uploadUrl`), **verification status** (with rejection reason + "Replace" when rejected), and **where it's shared** (companies, from grants). Actions:
- **Share with a company** → opens the share picker sheet (companies the worker belongs to that don't yet have it) → `POST grants/document`.
- **Stop sharing** with a company → confirm → `DELETE grants/document`.
- **Remove from wallet** → confirm (warns it revokes all shares) → `DELETE /wallet/documents/:id`.
- **Replace** (rejected/expired) → re-run the add flow for that type. *(V1: remove + add; a dedicated replace endpoint is a later nicety.)*

### 4.8 Sharing centre — `wallet/sharing.tsx` + `sharing/[companyId].tsx`
**Purpose:** the control panel — what each company can see.
- **`sharing.tsx`:** list every company the worker belongs to (from work-context memberships), each showing a summary ("Payroll · 2 documents" or "Nothing shared"). Companies with active grants first.
- **`sharing/[companyId].tsx`:** manage one company:
  - **Payroll** toggle (bank + tax + super as one purpose) → ON opens the **consent sheet** (§6) → `POST grants/payroll`; OFF → confirm → `DELETE grants/payroll/:companyId`.
  - **Documents** shared with this company → list with "Stop sharing" each; "+ Share a document" → picker of owned docs not yet shared.
- **States:** loading, empty ("You haven't shared anything with anyone yet"), error, success.
- **Data:** `useGrants()`, work-context memberships, the grant/revoke mutations → invalidate `['wallet','grants']` + `['my-documents', companyId]`.

### 4.9 Compliance bridge (the payoff) — enhance `(more)/compliance.tsx`
**Purpose:** turn "Company X requires Driver Licence" into a one-tap wallet share.
- Reads `my-documents` (company-scoped). For each required doc, use `walletMatch`:
  - `shared` present → **"Shared from wallet ✓"** + verification badge (no re-upload).
  - `candidate` present (owned, not shared) → **"You have this — Share with {company}"** → `POST grants/document` (consent sheet) → flips to Shared.
  - neither → **"Add to wallet"** → opens add flow for that canonical type → then offer to share.
- This is what makes the wallet valuable: upload once, satisfy every company by consent.

---

## 5. Key end-to-end workflows

1. **Add a document:** Wallet → Documents → Add → search "Driver" → fill number/expiry → snap photo → Submit → *Pending* → (WhiteFleet verifies) → *Verified ✓*.
2. **Share payroll to get paid:** Sharing → Acme → toggle Payroll → consent sheet → Shared. Acme's admin now sees bank/tax/super live (client app). Worker edits bank later → Acme sees the new value automatically (live read-through; no re-share).
3. **Satisfy a requirement from the wallet:** Compliance (Acme) → "Driver Licence required — you have it" → Share → requirement shows "Met from wallet (Verified)". No re-upload.
4. **Revoke:** Sharing → Acme → toggle Payroll off (or Stop sharing a document) → confirm → access gone instantly; the consent ledger entry remains server-side.

---

## 6. Consent & sharing UX (the heart of the model)

A **consent sheet** precedes every *new* share — plain language, explicit fields, revocability:
> **Share payroll details with Acme Mining?**
> They'll be able to see your **bank account, tax (TFN), and super** so they can pay you.
> You can stop sharing any time. — **[Share]** · Cancel

- For documents: "Share your **Driver Licence** with **Acme**? They'll see this document while you work with them."
- The sheet's copy version is sent as `promptCopyVersion` (consent evidence) — define `PAYROLL_SHARE_COPY = 'payroll-share/v1'` and `DOC_SHARE_COPY = 'doc-share/v1'` constants; bump when copy changes.
- **Revoke** is a confirm sheet with the consequence stated ("Acme will immediately lose access").
- Because sharing is **live read-through**, there is **no "wallet changed — re-share" prompt** — editing the wallet updates every active grant automatically. (We deliberately dropped the old drift model.)

---

## 7. Verification UX

- Badges everywhere a document appears: **Pending review** (amber, clock), **Verified** (green, check), **Rejected** (red, with reason).
- New uploads land as **Pending** with copy: "WhiteFleet is reviewing this — usually within a day." (Honest; manual review.)
- **Rejected** → show the reviewer note + a prominent **Replace** action.
- **Verified** docs carry the trust everywhere they're shared — the company sees "Verified ✓" without re-checking. (Badge wording = "WhiteFleet-checked"; true registry authentication is future.)
- Expiry (client-computed from `values.expiry`): **Expiring soon** (≤30 days) and **Expired** chips, surfaced as Today prompts too.

---

## 8. Dependencies (new — justified)

- `expo-image-picker` — camera + photo library (licence photos). No current way to capture.
- `expo-document-picker` — PDFs/certs.
- `expo-file-system` — read picked file → base64 for `POST /wallet/documents`.
- Reuse existing: `@gorhom/bottom-sheet` (consent + pickers), `expo-haptics`, design tokens, RNR components.
- `app.json` permission strings: camera + photo library usage descriptions (mirroring the existing expo-location pattern). Consent copy must note that ID images are processed by WhiteFleet for verification.

---

## 9. API & state layer

**`src/api/types/wallet.ts`** — `CatalogueItem`, `CatalogueField`, `WalletDocument`, `Grant`, `FinancialDetails`, `ProfileDetails`, plus `VerificationStatus`, `WalletCategory` unions and an `OK`/result types as needed.

**`src/api/endpoints/wallet.ts`** — thin typed fns, **all `scoped:false`** except the bridge:
`getDocumentCatalogue`, `getWalletDocuments`, `addWalletDocument`, `removeWalletDocument`, `getGrants`, `grantPayroll`, `revokePayroll`, `grantDocument`, `revokeDocument`, `getFinancialDetails`, `updateFinancialDetails`, `getProfileDetails`, `updateProfileDetails`. (Compliance bridge reuses existing `getMyDocuments` — scoped.)

**`src/features/wallet/hooks/`** — TanStack Query hooks, golden-template shape:
- Queries: `useCatalogue` (long staleTime — admin-curated), `useWalletDocuments`, `useGrants`, `useFinancialDetails`, `useProfileDetails`.
- Mutations: `useAddWalletDocument`, `useRemoveWalletDocument`, `useGrantPayroll`, `useRevokePayroll`, `useGrantDocument`, `useRevokeDocument`, `useUpdateFinancialDetails`, `useUpdateProfileDetails`.
- **Query keys** (worker-global → **no** companyId): `['wallet','catalogue']`, `['wallet','documents']`, `['wallet','grants']`, `['wallet','financial']`, `['wallet','profile']`. The bridge key keeps companyId: `['my-documents', companyId]`.
- **Invalidation map:**
  - add/remove doc → `['wallet','documents']` + `['my-documents', companyId]`.
  - grant/revoke (payroll or doc) → `['wallet','grants']` + `['my-documents', companyId]`.
  - financial/profile update → `['wallet','financial']` / `['wallet','profile']`.

---

## 10. Edge cases & error handling

- **No memberships** — wallet still works (hold + verify); Sharing shows "Join a company to share." Sharing actions hidden.
- **File too large / wrong type** — validate client-side before upload; clear inline error.
- **Permissions denied** (camera/photos) — graceful prompt with a "open Settings" hint; fall back to file picker.
- **Offline** — reads show cached (TanStack); mutations error with retry (no silent queue in V1).
- **Rejected doc** — reason shown; Replace path.
- **Expired doc** — chip + Today prompt; sharing still allowed (company sees expiry).
- **Guard every list** `Array.isArray(x) ? x : []` (rule #3). Never read `.data` twice (envelope already unwrapped).
- **Company switch** — wallet data is global (unaffected); only the compliance bridge refetches via `['my-documents', companyId]`.

---

## 11. Security & privacy

- Mask TFN, account number, USI by default; reveal on explicit tap; never log them.
- Consent sheets capture `promptCopyVersion` + the server records IP/UA — the legal trail.
- Files go to the worker-documents bucket via the server (base64 POST); the worker sees a public `uploadUrl` for their own docs.
- Make the "WhiteFleet processes ID images for verification" disclosure visible at upload (privacy honesty).

---

## 12. Quality bar (per feature, before "done")

`npx tsc --noEmit` clean + `npx expo export --platform ios` bundles. Every screen ships 4 states, tokens-only styling, RNR components, large tap targets, haptics on commit, device-verified. Capture real payloads into `api-samples/` and reconcile `src/api/types/wallet.ts` before building UI on top of a shape (rule #1).

---

## 13. Build phases (small, shippable, reviewable steps)

Each phase is independently testable and committed.

- **Phase 0 — Foundations:** deps (`expo-image-picker`, `expo-document-picker`, `expo-file-system`) + app.json permissions; `src/api/types/wallet.ts` + `endpoints/wallet.ts` (all `scoped:false`); capture real payloads into `api-samples/`; `src/lib/file-picker.ts` (camera/library/file → `{base64,mimeType,fileName}` with size/type guards).
- **Phase 1 — Wallet hub + Documents (read):** hub shell with section cards; owned-documents list (grouped, verification badges, expiry chips); document detail sheet (view only). 4 states. *(Proves the read side end-to-end.)*
- **Phase 2 — Add document:** the search-first catalogue → dynamic field form → file upload → submit (pending). Hook + invalidation. This is the worker's core create action.
- **Phase 3 — Personal / Bank / Tax & Super:** view + edit screens over `employee-profile-details` / `employee-financial-details`, masking, save. (Pure CRUD, lower risk.)
- **Phase 4 — Sharing centre + consent:** sharing list, per-company manage, payroll toggle + consent sheet, document share/revoke. The grant engine on mobile.
- **Phase 5 — Compliance bridge:** enhance the Compliance screen with `walletMatch` (Shared / Share / Add to wallet). This lights up the business value.
- **Phase 6 — Today prompts + polish:** surface wallet prompts (requirements, expiring, rejected) on Today; expiry computation; empty/onboarding polish; device pass.

Recommended order is exactly the above (read → create → owned data → share → bridge → surface). We can ship after each phase.

---

## 14. Open decisions for you

1. **Wallet entry point prominence** — More → Wallet (recommended) vs. a dedicated tab. (4 tabs are set; I lean More + Today prompts.)
2. **Personal details vs. existing Profile** — fold the existing `(more)/profile` into Wallet → Personal, or keep both? (Recommend: Wallet → Personal is the owned-data home; Profile stays for account/sign-out.)
3. **Document re-upload after rejection** — V1 "remove + add" (recommended, no server change) vs. add a `replace` endpoint now.
4. **Catalogue search** — client-side filter (recommended; small list, instant) vs. server `?q=` (we'd add it to the catalogue endpoint).

My recommendations are the parenthesised options. Confirm these (or adjust) and I'll start **Phase 0**.
