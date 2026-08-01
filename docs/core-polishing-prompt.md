# WhiteFleet — Strategic Planning Prompt
## Complete Phase-Based Implementation Plan

> **HOW TO USE THIS PROMPT**
> This is a multi-phase strategic planning session. Your first task is to deeply analyse the codebase and produce a comprehensive strategic document — not write code. Read every referenced file, cross-reference the architecture documents, and produce a plan that can drive 4-6 weeks of focused implementation.

---

## CONTEXT: What WhiteFleet Is

You are working on **WhiteFleet** — a Workforce Management SaaS platform for the Australian labour-hire / staffing agency industry. It is NOT a simple HR tool. Its core business strategy is to accumulate a network of workers across the country and eventually become a labour marketplace.

**You have two critical architecture reference documents:**

### `@understanding.md` — High-Level System Overview
A broad overview of all modules, the four applications (Platform App, Client App, Mobile App, Server), user roles, the database schema, and what is done vs undone. **Use this as a reference map, not as a specification.** Some parts are aspirational, some are partially wrong. Treat it as a compass, not a contract.

### `@business-model-and-architecture.md` — Ground Truth Document
This is the **single most important document** in the codebase. It explains:
- The real business model: software is the acquisition channel; the **worker network is the product**
- Why workers are **global entities**, not company-owned — they live in `users` table and connect to companies via `user_company_memberships`
- The **Worker Wallet** concept: workers own their documents and compliance data; companies only get access when the worker explicitly consents
- The correct **invite & onboarding flow**: admin invites by email → worker registers on mobile → worker chooses to accept or decline the company → membership is created
- Which server endpoints already exist and which are missing
- The business-critical importance of the invite flow

**Before planning anything, internalise this distinction:**
```
WRONG mental model: Company owns its workers, their documents, their data
CORRECT mental model: Workers own themselves. Companies form relationships with workers.
                      Workers carry their wallet (documents, training, history) everywhere.
                      Multiple companies can "employ" the same worker simultaneously.
```

---

## CURRENT STATE: What Is Actually Complete

The following modules are **production-ready** and should NOT be re-architected during this planning session:

### ✅ Auth Module
Complete across Client App, Platform App, and Mobile App. Supabase Auth + JWT. Any future changes are separate work.

### ✅ Employee Module (Partial)
**Client App:**
- Worker invite flow (using correct `POST /auth/invite-existing-user` endpoint)
- Worker release flow
- Worker profile page exists but needs restructuring (later work)

**Mobile App:**
- Accept company invite
- Get released from company
- *(Nothing else is built in mobile yet)*

### ✅ Task & Task Template Module (Partial)
**Client App — Complete:**
- Task template CRUD — fully working, can define templates with custom completion fields, photo proof, signature, etc.
- Task creation from templates — working correctly
- Kanban board — shows all company tasks, updates status, shows task details on card click
- Completion flow — "Mark as Complete" triggers completion fields upload (photo, signature, custom fields)
- Job Approvals page — manager/admin sees completed tasks with submitted proof and can approve/reject
- Approved tasks are locked (cannot revert status)

**Platform App — Complete:**
- Global task template management — complete, usable by client apps

**Mobile App — NOT STARTED**
- Everything related to tasks on mobile is missing

### ⚠️ Known Gaps in the Task Module (Must Fix)
1. **No date filters on kanban** — need Today / This Week / This Month / Custom Range filters
2. **No view toggle** — users should be able to switch between Kanban and Table view on the same page
3. **No team-scoped task visibility** — a manager currently sees ALL company tasks, not just their team's tasks. This is blocked by the Department/Supervisor module not being built yet.

---

## WHAT NEEDS TO BE BUILT: The Four Pending Systems

The following are the four interconnected systems that, when completed, will bring the app to approximately 50% production-readiness. They are listed from most foundational to most complex.

---

### SYSTEM 1 — Department & Supervisor Architecture (HIGHEST PRIORITY)

**The problem:** There is no concept of a supervisor managing a specific sub-team. Currently, managers see everything in the company. This is architecturally broken for any real organisation.

**What exists in the codebase:** There is a `departments` table and possibly a "leader" or "head" field. Examine this table structure carefully.

**The intended design (think through this deeply — the following is a rough hypothesis, not a confirmed design):**
- Admin creates **departments** (e.g., "Security Team A", "Night Shift Crew", "Site B")
- Admin assigns **workers to departments**
- Admin designates one worker as the **department leader** (supervisor)
- The supervisor's role in the system upgrades to effectively `manager` but **scoped only to their department**
- This scoping must cascade to: task visibility, attendance visibility, compliance review, approval queues

**Questions to answer during planning:**
- Does the existing `departments` table support a "leader" FK? If not, what schema change is needed?
- How does department membership interact with `user_company_memberships` and `user_details`?
- When a supervisor logs into the client app, how does the UI filter everything to their department only? Is this a server-side filter param or a client-side derived role?
- Can a worker belong to multiple departments? (Likely yes — e.g., a worker on two sites)
- How does department scoping work on the mobile app? Does a supervisor see a special "supervisor dashboard" when they view their company?
- **Suggested starting hypothesis:** Add `department_leader_id` FK to the `departments` table. When `resolveActor()` runs for a department leader, inject `department_id` scope into all downstream queries. All service functions that currently accept `company_id` also accept optional `department_id` filter. Review this hypothesis against the schema.

---

### SYSTEM 2 — Roster Module (CRITICAL DEPENDENCY)

**The problem:** The roster module exists in concept but its relationship to tasks, attendance, and the daily work loop is unclear. This is blocking completion of the task module, the attendance module, and the mobile app experience.

**What exists in the codebase:** `roster_templates`, `roster_blocks`, `user_roster` tables. Examine the existing service files for these.

**The conceptual model to verify and build on:**

A **Roster Template** is a repeating schedule pattern — e.g., "Week A: Mon/Tue/Wed work, Thu/Fri off; Week B: Thu/Fri/Sat work, Mon/Tue/Wed off."

A **Roster Block** is a single time slot within that pattern — e.g., "Day Shift: 6am–2pm at Site A."

A **Worker is assigned to a Roster Template** via `user_roster`. From that point, the system can calculate every shift a worker has for weeks ahead.

**The critical question: How do Tasks and Rosters connect?**

*Hypothesis (verify this against the codebase — it may be wrong):*
- Tasks are NOT automatically generated from rosters. They are independent.
- However, tasks CAN be filtered and displayed relative to a worker's active shift (i.e., "show me tasks for today" means "tasks whose due date aligns with my active roster block today").
- Alternatively, **task templates can be linked to roster templates** so that every time a shift starts, a set of tasks is auto-generated for the workers on that shift. This would be the `compliance_automation_flows` concept extended to roster-based triggers.
- The most likely correct model: Rosters define WHEN/WHERE, Tasks define WHAT TO DO. They are loosely coupled via date/time overlap, not a hard FK. A manager assigns tasks with a due date; the roster tells you who is working that day.

**Questions to answer during planning:**
- Does any existing FK exist between `task_templates` / `tasks` and `roster_templates` / `roster_blocks`? If yes, document this. If no, should it exist?
- When a worker views "today's tasks" on mobile, how does the system know which tasks to show? Is it: (a) all tasks assigned to that user with today's due date, or (b) tasks associated with the worker's active roster block?
- How does "clock-in" connect to roster? Does clocking in validate that the worker has an active roster block at that time/location? Or is clock-in completely independent?
- **For the map view in Client App:** the roster presumably has a **location** (site address / GPS coordinates) stored per roster block. The map should show: where workers SHOULD be (roster location) vs where they CLOCKED IN (actual GPS). Confirm this data model exists.
- **Suggested model for roster-task connection:** Keep them loosely coupled. Roster blocks have a `location` and `time range`. Tasks have a `due_date` and optional `assigned_group_id` or `department_id`. The UI joins them visually (e.g., show tasks on the roster calendar view) but no hard DB FK required initially.

---

### SYSTEM 3 — Attendance & Map Module

**The problem:** Clock-in/clock-out with GPS exists as a concept but the client app's map view is incomplete and the mobile app has no clock-in UI at all.

**What exists:**
- `user_attendance` table with clock-in/out records. Confirm it has `latitude`, `longitude`, `timestamp`, `photo_url` fields.
- Client App: a "Map" page exists in the design/routing but is not fully built.
- Mobile App: no clock-in UI exists.

**What needs to be built:**

**Mobile App — Clock In/Out flow:**
- Worker sees their active roster block (shift) for today
- "Clock In" button is prominent; captures GPS coordinates at the moment of tap
- Optional: photo capture (selfie proof) — make this configurable per company
- Clock-out is equally simple
- Should warn if worker is clocking in outside the expected roster location (geofence check — discuss whether this is a hard block or just a warning)

**Client App — Attendance Map:**
- This is the primary attendance management screen; a tabular fallback should also exist
- The map should display simultaneously:
  - **Roster locations** — where workers SHOULD be (pins from roster blocks, today's shift)
  - **Clock-in locations** — where workers actually ARE (pins from `user_attendance`)
  - **Worker status** — clocked in (green), not yet clocked in (yellow), clocked out (grey), absent (red)
- Clicking a worker's pin shows their details: name, clock-in time, photo proof if any
- Admin can manually override clock-in/out for a worker from this view

**Map library decision — think through this:**
*Suggested option: `react-leaflet` with OpenStreetMap tiles (free, no API key) for the initial build. If Google Maps is already used elsewhere in the project, use `@vis.gl/react-google-maps`. For clustering many worker pins: `react-leaflet-markercluster` or the Google Maps clustering API. Examine the existing codebase — if any map library is already installed or partially used, use that.*

**Questions to answer:**
- Does `user_attendance` have GPS columns? What are they named?
- Does `roster_blocks` have a location FK or direct lat/lng?
- Is there already a map library in `package.json`? (Check before recommending one)
- How should absence be calculated? (Worker has a roster block today but no `user_attendance` record by, say, 30 minutes after shift start)

---

### SYSTEM 4 — Worker Wallet, Compliance & Training (MOST COMPLEX)

**This is the most architecturally critical system to get right. Do not rush this planning.**

**The Core Principle (from `@business-model-and-architecture.md`):**
> Workers OWN their documents and training records. These live at the platform level (`user_documents`, `user_id` scoped) NOT at the company level. Companies can REQUEST access to these documents. Workers GRANT access. Access can be revoked.

**The Wallet Concept:**
Think of it like a digital identity wallet (similar to a government MyGov account). A worker's Driver License, Police Check, First Aid Certificate, Bank Details, Tax File Number — all live in their wallet. When they join Company A, they might share their Driver License and Police Check. When they join Company B, they share the same Driver License (same document, not a copy). If they leave Company A, Company A loses access. The document stays in the worker's wallet.

**What exists in the codebase:**
- `user_documents` table — examine its structure. Is it keyed by `user_id` only, or does it have a `company_id` FK? If it has `company_id`, this is architecturally wrong and needs a migration plan.
- `document_library` — defines document types (e.g., "Police Check") — can be global or company-scoped
- `training_library` — defines training items
- `roles_details` — links document/training requirements to a role
- `compliance_automation_flows` — automated workflows

**What needs to be designed:**

**Step 1 — Document Sharing Model:**
There must be a `document_sharing_permissions` table (or similar) that tracks:
```
worker_id → document_id → company_id → status (pending_share | shared | revoked)
```
When a worker accepts a company invite, this table is populated for the documents that the company's role requirements specify. Worker can individually revoke.

*Investigate: does this table exist? If not, design it. What does `acceptCompanyInvitation()` currently do regarding documents?*

**Step 2 — Compliance Requirements Resolution:**
When a worker is assigned a role in a company, the system should:
1. Look up `roles_details` for that role → get required document types + required training items
2. For each required document: check if worker already has it in their wallet → if yes, auto-link with a "pending share" request → if no, request worker to upload it
3. For each required training: check if worker has completed it → if no, send notification to complete it

**Step 3 — Mobile App — Compliance Screen:**
- Worker sees a "Work Compliance" section per company (inside the company mini-app)
- Lists all required documents with their status: ✅ Uploaded & Approved / ⏳ Uploaded, Pending Review / ❌ Missing / ⚠️ Expiring Soon / 🔴 Expired
- Worker can tap a missing document → upload photo (front/back if required) + set expiry date if applicable
- Lists all required training modules with status: ✅ Complete / ⏳ In Progress / ❌ Not Started
- Worker can tap a training item → view content (PDF, video, or text) → mark complete
- Worker can see "shared with companies" — a privacy-facing list of which companies can see which documents

**Step 4 — Client App — Compliance Management:**
- Admin/Supervisor sees each worker's compliance status (% complete per worker)
- Drill into a worker → see their documents (submitted, pending approval, expired)
- Admin reviews a submitted document → Approve or Reject with a note
- Compliance automations: "When a new worker is assigned Role X, send them a compliance checklist"
- Expiry alerts: workers whose documents expire within 30 days appear in a dashboard widget

**Questions to answer during planning:**
- What is the current `user_documents` schema? Does it have `company_id`? This determines whether a migration is needed.
- Does `acceptCompanyInvitation()` on the server currently handle document sharing at all?
- What does the "Information Library" contain vs the "Training Library"? Information seems to be static reading material (policies, procedures) while Training is interactive (complete + mark done). Confirm this.
- For training content — what format is it stored in? URLs to PDFs? Rich text in DB? Videos? This affects the mobile rendering.
- **Suggested document sharing architecture:**
  - Add `document_access_grants` table: `(id, document_id, granted_to_company_id, granted_by_user_id, status, created_at, revoked_at)`
  - `user_documents` remains purely user-scoped (no `company_id`)
  - Companies query documents via JOIN through `document_access_grants`
  - During invite acceptance, auto-create `document_access_grants` records with status `pending_worker_confirmation` for documents the role requires

---

## MOBILE APP — The Complete Experience Design

**Reference App for UX Inspiration:** Connecteam (not copied, only inspired by structure and quality)

**Architecture of the Mobile App experience:**

```
AFTER LOGIN → Home Screen
  Shows: list of companies the worker is a member of
  Each company card: company logo, name, worker's role, compliance %, active shift indicator
  
TAP COMPANY → Company Mini-App (think of it as entering a separate app per company)
  Bottom navigation:
    🏠 Home        — Today's overview: active shift, pending tasks, compliance alerts
    ✅ Tasks        — Task list for this company (assigned to me)
    🕐 Time Clock   — Clock in/out
    📋 Compliance   — My documents & training for this company
    👤 Profile      — My profile as seen by this company

GLOBAL NAVIGATION (outside company context):
  🔔 Notifications — All alerts across all companies
  👛 My Wallet     — All my documents, all my training, all companies I've shared with
  ⚙️ Settings
```

**This mini-app-per-company concept is core to the worker experience.** Each company feels like a separate app context. The worker switches companies by going back to the home screen. This directly reflects the data model where workers have company-scoped `user_details` but global `user_documents`.

**Task flow on mobile:**
1. Worker opens Tasks tab for Company A
2. Sees tasks assigned to them, sorted by due date
3. Taps a task → sees description, completion requirements (photo needed? signature? custom fields?)
4. Taps "Start Task" → status changes to In Progress
5. Taps "Mark Complete" → upload photos, draw signature on canvas, fill custom fields → submit
6. Task moves to "Pending Approval" state
7. If manager approves → task shows as Approved (locked)
8. If manager rejects → task returns to worker with rejection note

---

## PLANNING INSTRUCTIONS — What You Must Produce

Do not write any implementation code in this response. Your output is a **Strategic Implementation Document** structured as follows:

### Section 1: Codebase Analysis
Read and analyse the following specific files/directories:
- `server/src/services/auth/` — especially `accept-company-invitation`, `invite-existing-user`, `team-users` services
- `server/src/services/tasks/` — task and task template services
- `server/prisma/schema.prisma` — the complete database schema
- `server/src/services/compliance/` or equivalent — if it exists
- `client/src/` — current routing structure and page components
- `mobile/src/` — current screen structure

For each, report:
- **What actually exists** (not what the docs say)
- **What schema fields are present** (especially for `user_documents`, `user_attendance`, `departments`, `roster_blocks`)
- **What server endpoints exist** vs what the docs claim
- **What is genuinely working** vs what is a skeleton

### Section 2: Data Architecture Decisions
Before any feature planning, resolve these architectural questions definitively:

1. **Document ownership model** — Does `user_documents` have `company_id`? If yes, plan the migration strategy.
2. **Department-supervisor model** — Does `departments` have a leader FK? Design the exact schema needed.
3. **Roster-task relationship** — Confirm or deny any existing FK. Recommend the coupling strategy.
4. **Attendance GPS fields** — Confirm `user_attendance` schema and what's missing.
5. **Map library** — Check `package.json` for any existing map library. Recommend based on what's there.

### Section 3: Phase Plan

Divide all work into **5 phases**. Each phase should be:
- Self-contained (can be demo'd independently)
- Logically sequenced (later phases depend on earlier ones)
- Achievable in approximately 1 week each

Use the groupings below as a starting point — you may adjust based on your codebase analysis:

**Phase 1 — Foundation: Departments, Supervisor Scoping & Task Module Completion**
*Goal: Fix the core team management architecture so that the existing task module works correctly at scale*
- Department CRUD with leader/supervisor designation
- Server-side scoping: all queries accept optional `department_id` filter
- Client App: manager sees only their department's tasks
- Task module: add date filters (Today / This Week / This Month / Custom)
- Task module: add table/kanban toggle view
- Mobile App skeleton: home screen → company list → company mini-app shell → tasks tab

**Phase 2 — Roster System & Time Clock**
*Goal: Workers know their schedule; attendance is tracked with GPS; map view works*
- Roster template and block CRUD in client app (admin builds schedules)
- Worker roster assignment
- Mobile App: time clock screen with GPS capture
- Client App: attendance map view with roster locations + actual clock-in pins
- Tabular attendance view as fallback
- Connect roster to task visibility (today's tasks = tasks due while worker's shift is active)

**Phase 3 — Worker Wallet & Compliance Core**
*Goal: Workers own their documents; companies can request and review them*
- Schema: confirm/migrate `user_documents` to be user-scoped only
- Schema: add `document_access_grants` table
- Mobile App: wallet screen (view all documents, upload new ones)
- Mobile App: compliance tab per company (required docs + training, upload flow)
- Client App: compliance management (review submitted docs, approve/reject)
- Training library: worker can view training content on mobile and mark complete

**Phase 4 — Compliance Automation & Notifications**
*Goal: The system proactively manages compliance without manual admin intervention*
- Compliance automation flows: trigger document requests when role is assigned
- Expiry tracking: alert workers 30 days before document expiry
- Dashboard widgets: compliance summary, expiring documents, missing completions
- Push notifications: new task assigned, document request, invite received, approval result
- Information Library: static content readable on mobile

**Phase 5 — Finance, Communications & Polish**
*Goal: The remaining operational modules and communications layer*
- Team chat (client + mobile)
- Operations posts / announcements feed (client + mobile)
- Payroll calculation from attendance records
- Invoicing
- Reports: attendance, compliance, task completion
- Settings: company profile, notification preferences

### Section 4: Risk Register
List the top 5 technical risks to the plan — things that could block progress or require architectural rework. For each:
- What is the risk
- What is the likelihood (high/medium/low)
- What is the mitigation

### Section 5: Open Questions for Client
These must be answered by the client before implementation begins on the relevant phase:
1. For attendance clock-in: is GPS-only sufficient, or is a selfie photo also required? Is geofencing a hard block or a soft warning?
2. For payroll: is it purely hours × rate, or are there penalty rates (overtime, weekend, public holiday loadings)? Is there an external payroll system (Xero, MYOB) to integrate with?
3. For document compliance: when a worker submits a document, is it auto-approved or does it require manual admin review?
4. For training content: what format is training content stored in? PDF links? In-app rich text? Video URLs?
5. For the wallet/document sharing: when a worker leaves a company, should that company's access to documents be immediately revoked, or should they retain a snapshot?
6. For departments: can a worker belong to multiple departments simultaneously? Can a department have multiple supervisors?
7. For the roster: can a worker be on multiple roster templates (e.g., different shifts on different weeks)?

---

## IMPORTANT IMPLEMENTATION PRINCIPLES

These are non-negotiable and must be reflected throughout the plan:

### 1. Multi-Tenant Isolation
Every query in the Client App **must** filter by `company_id`. Use `resolveActor()` on every server endpoint. Never allow company A to see company B's data.

### 2. Worker Data Sovereignty (from `@business-model-and-architecture.md`)
Documents and training records are **worker-owned, not company-owned**. Any feature that stores worker documents under a `company_id` is architecturally wrong and must be flagged.

### 3. The Invite Flow is Sacred
The correct employee onboarding flow is: Admin invites by email → Worker registers on mobile → Worker accepts → Membership created. The "Admin creates everything" shortcut (`POST /auth/team-users`) is a legacy fallback, not the primary flow. New UI must default to the invite model.

### 4. Global → Company Resource Inheritance
Platform creates global templates (document types, task templates, role templates, training). Companies inherit these and can fork them. Never duplicate global resources — always fork. The `fork-global-resources.service.ts` on the server handles this; understand it before building any library management UI.

### 5. Role-Based Access is Enforced at the Server
The client app should reflect permissions in the UI, but the server must enforce them. Never trust client-side role checks alone.

### 6. Mobile UX Philosophy
The mobile app is a **worker's companion**, not a stripped-down admin panel. It should feel like a consumer app (WhatsApp quality, Connecteam structure). Every interaction on mobile should be optimised for someone using it with one hand while wearing work gloves.

---

## DELIVERABLE FORMAT

Your output should be a structured document approximately 2,000–3,000 words with:
- Clear headings per section
- Tables where comparing options or listing schemas
- Code blocks only where showing a schema diff or DB table structure
- Explicit "CONFIRMED" / "UNCONFIRMED — NEEDS VERIFICATION" labels on any architectural claims
- A final one-page summary: the 5 phases, their goals, their key deliverables, and their dependencies

Think deeply. Cross-reference everything. The goal is not to write the fastest plan — it is to write the most **correct** plan, so that when implementation begins, architectural mistakes are not discovered mid-build.