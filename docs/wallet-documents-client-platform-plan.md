# Wallet Documents — Client & Platform Implementation Plan (for review)

> Status: **plan, awaiting approval.** No code written yet.
> Surfaces: **Client** (company web, `client/`) and **Platform** (`platform/`). Mobile (the worker's add/share UI) is planned separately, after this.
> Depends on the server work in `wallet-documents-server-plan.md`. Authoritative model: `WHITEFLEET_V1_UNDERSTANDING.md` §10.6.

## What each surface is responsible for
- **Client (company):** keep documents **canonical** at creation; show, on a worker, which requirements are **met from the Wallet** and the **verification badge**.
- **Platform (WhiteFleet):** **curate** the catalogue (incl. wallet fields) and **verify** the AI exception queue.

---

# PHASE 1

## CLIENT (company web)

### C1. Documents library — search-first "Add document" (kills fragmentation)
File: `client/src/features/compliance/documents-library-page.tsx` (today: separate **Import** dialog + free-type **Create**).
- Replace the two entry points with **one "Add document"** that opens a **search over the global catalogue** (`GET /api/documents/templates`). Picking a result **one-tap forks** it (`POST /fork/document`) — the import becomes invisible.
- "Create a company-specific document" appears **only after a search returns nothing**, framed as the exception.
- **Duplicate guard:** on the custom-create path, call `GET /api/documents/canonical-match?name=` (debounced). On a hit, intercept with *"WhiteFleet already has Driver Licence — import it instead?"* → **Import** primary, "create anyway" secondary.
- **Empty state** (fresh company, nothing imported): funnel to the catalogue — "Import the documents your roles need" with the common set suggested.

### C2. Designation requirement picker — canonical only
File: `client/src/features/hrm/designations-page.tsx` (requirements step).
- The document picker selects from the company's **canonical (forked)** library entries; mark canonical vs custom; nudge toward Import. (Mostly inherited once C1 keeps the library clean — verify it doesn't allow free-typed requirements.)

### C3. Employee Detail — "met from wallet" + verification badges
File: `client/src/features/people/employee-detail-page.tsx`, **Documents tab** (reads `GET /api/resource-center/users/:id/documents`, now enriched with `satisfiedFromWallet` + verification).
- Per requirement, when satisfied from the Wallet, show **"Met from wallet"** with the shared document and a **verification badge** (AI-checked / Verified / Pending) instead of an awaiting-upload row — **no re-review needed** for WhiteFleet-verified docs.
- Custom requirements keep the existing upload + approve/reject flow.
- Four states throughout (loading / empty / error / success), matching the Financial tab we just shipped.
- *(Optional)* a small "Shared wallet documents" section listing everything the worker shared (`GET /api/wallet/shared/:id/documents`) with badges.

## PLATFORM (WhiteFleet)

### P1. Catalogue management — wallet fields
File: `platform/` Library → Documents editor.
- Add controls to the global document editor: **`wallet_eligible`** toggle, **`wallet_category`** (identity / right-to-work / licences / certifications), **`wallet_fields`** schema builder (key/label/required/type), and `requiresUpload`. This is how staff curate which catalogue types appear in the worker's Wallet and what fields they collect.

### P2. Verification review queue (the human exception desk)
New Platform screen.
- List `GET /api/platform/wallet-verifications?status=needs_review`: each item shows the **document image**, the **claimed type**, the **worker-entered values**, the **AI `extracted_fields` + confidence**, and flagged issues.
- Actions → `PATCH /api/platform/wallet-verifications/:id` `{ status:'verified'|'rejected', notes }`.
- Keep it fast (keyboard-friendly approve/reject) — AI clears the bulk, humans handle the edge.

---

# PHASE 2

## Client / Platform
1. **Platform merge/promote tool** — UI over the Phase 2 server endpoints: merge a stray custom into its canonical type; promote a popular custom to global. Cleans up fragmentation that slipped through and grows the catalogue.
2. **Authenticated badge** — surface government-registry (DVS) authentication once the server integration lands (badge "Authenticated" above "WhiteFleet-checked").
3. **Compliance dashboards** — verification coverage, expiring credentials, per-company readiness.
4. **(Decision-gated)** training-as-credential surfaces, if adopted.

---

## Conventions to follow (both apps)
- Client: `useApiQuery`/`useApiMutation`, `useAuth().api`, `useCompany().companyId`, `?companyId=` scoping, four states, `Array.isArray` guards — exactly as the shipped Financial tab.
- Don't free-type anything that should be canonical; the **id** is the source of truth, names are labels.
- Reuse existing components (Card, Tabs, Dialog, Badge, Skeleton); no new design system.

## Verification (per app)
- Client typechecks clean (`tsc -b`); Platform typechecks clean.
- Fresh company: "Add document" funnels to catalogue; typing a canonical name triggers the import-instead guard; custom path only reachable after empty search.
- A worker who shared a Driver Licence shows "Met from wallet — Verified ✓" on the company's Employee Detail; revoke → reverts to awaiting.
- Platform: a flagged doc appears in the review queue and Verify/Reject updates its badge end-to-end.
