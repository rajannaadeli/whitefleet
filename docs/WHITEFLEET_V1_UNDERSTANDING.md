# WhiteFleet — Version 1 Understanding Document

> **Status:** Version 1 (Phase 1). Client web app and Platform web app are feature‑complete and deployable. The Mobile app is **specified and partially scaffolded but not yet production‑ready**.
>
> **Purpose:** This is the single source of truth for what WhiteFleet V1 *is* and how every shipped feature works across the Client, Platform, and Mobile surfaces. It is written for future development and onboarding. It documents **only the V1 scope** — features deliberately deferred to later phases are listed in §13 so nobody mistakes a scoped‑out feature for a missing one.
>
> **Companion document:** `business_model_and_architecture.md` — the strategic "why." This document summarises it in §2 and then focuses on the "what" and "how."

---

## Table of Contents

1. [What WhiteFleet Is](#1-what-whitefleet-is)
2. [The Business Model (summary)](#2-the-business-model-summary)
3. [The System at a Glance — Four Surfaces, One Brain](#3-the-system-at-a-glance--four-surfaces-one-brain)
4. [Roles & Permissions](#4-roles--permissions)
5. [The Data Model That Makes It Work](#5-the-data-model-that-makes-it-work)
6. [The End‑to‑End Lifecycle](#6-the-end-to-end-lifecycle)
7. [Client App — Every V1 Feature](#7-client-app--every-v1-feature)
8. [Platform App — Every V1 Feature](#8-platform-app--every-v1-feature)
9. [Mobile App — Role & Planned V1 Features](#9-mobile-app--role--planned-v1-features)
10. [The Critical Cross‑App Handshakes](#10-the-critical-cross-app-handshakes)
11. [Server & API Reference](#11-server--api-reference)
12. [Technology Stack](#12-technology-stack)
13. [Explicitly Out of V1 Scope](#13-explicitly-out-of-v1-scope)
14. [Deployment Status & Readiness](#14-deployment-status--readiness)

---

## 1. What WhiteFleet Is

WhiteFleet is a **workforce management platform for the labour‑hire / staffing industry**, built first for the **Australian blue‑collar and field‑services sector** (mining, construction, security, cleaning, logistics, healthcare). Every company record carries an **ABN** (Australian Business Number), and the product assumes the Australian employment context.

In plain terms: **it is the operating system a staffing company uses to manage the workers it places at job sites.**

The everyday problems it solves:

| Problem without WhiteFleet | What V1 provides |
|---|---|
| Workers don't show up at the right place/time | Roster schedules + GPS clock‑in/out |
| Paper‑based compliance (licences, certs, ID) | Digital document, training & information libraries tied to job roles |
| No live visibility into the working day | Live clock‑in board, task tracking, job approvals |
| Onboarding workers is slow and manual | Invite flow + a shared global worker pool |
| Manual timesheet collation for payroll | Timesheet summary + CSV export to an external payroll system |
| Keeping multiple client companies separate | Strict multi‑tenant isolation by `company_id` |

---

## 2. The Business Model (summary)

> Full detail lives in `business_model_and_architecture.md`. This is the condensed version every developer needs in their head.

WhiteFleet is **not** sold primarily as software. The software is the **distribution mechanism**; the real asset being built is the **worker network**.

```
THE WHITEFLEET FLYWHEEL
  STEP 1  Give staffing companies the software (Client app) to run their workforce.
  STEP 2  Workers register on WhiteFleet via the Mobile app — they own their
          profile, documents and certifications (the "wallet").
  STEP 3  WhiteFleet accumulates the largest worker pool in its market. Workers
          stay with WhiteFleet, not with any single employer, and can be shared
          across multiple companies.
  STEP 4  WhiteFleet becomes the marketplace: employers find workers, workers
          find work, WhiteFleet earns on placements. (Marketplace = future phase.)
```

**The single most important architectural consequence:** a **worker is a global entity**, not company‑owned. A worker exists once in WhiteFleet and can hold **memberships in many companies** at the same time. Their identity, documents and platform profile follow them; what a company sees is granted by a **membership** the worker accepted. This is why the invite/accept handshake (§10) is the heart of the product, not a detail.

---

## 3. The System at a Glance — Four Surfaces, One Brain

```
┌──────────────────────────────────────────────────────────────────────────┐
│                              WHITEFLEET                                     │
│                                                                            │
│   ┌────────────────────┐                      ┌────────────────────────┐   │
│   │   PLATFORM APP     │                      │      CLIENT APP        │   │
│   │   (platform/)      │                      │      (client/)         │   │
│   │   WhiteFleet staff │  ◄───── server ────► │  Staffing company      │   │
│   │   "god mode":      │                      │  admin / supervisor /  │   │
│   │   companies,       │                      │  accountant. Runs the  │   │
│   │   approvals,       │                      │  company's workforce,  │   │
│   │   worker pool,     │                      │  rosters, attendance,  │   │
│   │   global libraries,│                      │  compliance, payroll.  │   │
│   │   billing, audit   │                      │                        │   │
│   └────────────────────┘                      └────────────────────────┘   │
│                                                                            │
│                    ┌──────────────────────────────┐                        │
│                    │         MOBILE APP           │                        │
│                    │         (mobile/)            │                        │
│                    │   The worker's companion:    │                        │
│                    │   accept invites, see roster,│                        │
│                    │   clock in/out, do tasks,    │                        │
│                    │   upload docs, training.     │                        │
│                    │   (Scaffolded, not shipped.) │                        │
│                    └──────────────────────────────┘                        │
│                                                                            │
│                 ┌──────────────────────────────────┐                       │
│                 │          SERVER (server/)         │                       │
│                 │   Express + Prisma + Supabase     │                       │
│                 │   One API for all three frontends │                       │
│                 └──────────────────────────────────┘                       │
└──────────────────────────────────────────────────────────────────────────┘
```

| Surface | Who uses it | One‑line role | V1 status |
|---|---|---|---|
| **Platform app** | WhiteFleet's own staff | Manage all companies, the global worker pool, shared template libraries, billing, audit | **Ready / deployable** |
| **Client app** | A staffing company's admin, supervisors, accountant | Run that company's workforce day‑to‑day | **Ready / deployable** |
| **Mobile app** | The individual worker | Accept work, clock in/out, complete tasks, manage compliance | **Specced + scaffolded, not yet shipped** |
| **Server** | All of the above | Single API, auth, multi‑tenant business logic | **Ready / deployable** |

The three frontends never talk to each other directly. **All coordination happens through the server**: the Client invites, the Mobile accepts, the Platform oversees — each by calling the same API.

---

## 4. Roles & Permissions

V1 has two role planes.

**Platform plane** (Platform app): WhiteFleet internal staff (super admin / admin). Manages the SaaS itself.

**Company plane** (Client + Mobile): roles are *scoped to a company membership* and drive everything in the Client app. There are four:

| Role | Primary surface | What they can do in V1 |
|---|---|---|
| `admin` | Client | Full access to the company: invite workers, manage departments, designations, leaves, rosters, holidays, payroll/timesheets, compliance libraries, settings. |
| `supervisor` | Client | Operational management **scoped to the departments they manage** — their team, attendance, rosters, clock‑in, tasks, job approvals, holidays. Cannot edit org‑wide settings, cannot manage all employees, cannot approve leave. |
| `accountant` | Client | Finance‑oriented: payroll/timesheets and (read) access. Does not see Workforce/Operations/Compliance sections. |
| `employee` (worker) | Mobile | Their own work: accept invites, see roster, clock in/out, complete assigned tasks, upload documents, complete training. |

The Client app's permission map (`client/src/hooks/use-role.ts`) is the authoritative reference. Highlights:

- **Supervisor scoping is real and server‑enforced.** `GET /team-users` and `GET /team-attendance` filter a supervisor down to their own departments — the frontend does not have to do the filtering.
- `canInviteWorkers` = admin **or** supervisor (supervisors invite into their own departments).
- `canAssignDepartments`, `canManageRoles`, `canEditEmployeeDetails`, `canAccessSettings` = **admin only**.
- Leave approval = **admin only** (matches the server's approve/reject permission).
- `canViewPayroll` / `canManageHolidays` gate the Payroll section (admin + accountant for payroll; admin + supervisor for holidays).

> **Naming note for future devs:** in the Client UI, **"My Team"** = the management surface for the workers a supervisor/admin manages (with the invite flow). **"All Employees"** = the org‑wide directory, admin‑only. They are intentionally two different lists.

---

## 5. The Data Model That Makes It Work

The schema is large; these are the entities that matter for understanding V1. The mental model: **global worker identity** on one side, **per‑company membership** on the other, joined by an accepted invitation.

### Global (worker‑owned, not company‑owned) — **the Wallet**
The worker's Wallet is the set of data that lives **once on the person** and follows them between companies. The model is **own it · grant it · read through it**: the worker owns each thing once; a **grant** authorises a company to see a given *purpose*; the company reads the worker's **live** values, filtered to its active grants. There is no per‑company copy — revoke a grant and the value disappears from that company's view (see §10.5).

| Table | Purpose |
|---|---|
| `users` | The global person. One row per human across all of WhiteFleet. |
| `worker_platform_profiles` | The "job‑seeker" profile: `headline`, `skills`, `availability_note`, and `visible_to_employers`. This is what a company browses in the worker pool. |
| `users_bank_details`, `users_tax_information` | The worker's **owned** bank / tax / super (BSB, account, TFN/ABN, fund, member number). **Already** keyed by global `user_id` (one per person, not per company) and read/written via `employee-financial-details` — *no migration needed*. The V1 wallet build only adds **grant‑gating** to the company‑side read (§10.5). |
| `wallet_documents` | The worker's **owned** documents & licences (identity, right‑to‑work, licences, certifications), created from the WhiteFleet **document catalogue** (the `document_library` rows flagged `wallet_eligible`). Each row holds the catalogue name/category/icon snapshot + the worker's field values + an optional uploaded file, **plus a `verification_status`** (unverified → AI‑checked → human‑verified / rejected) so a shared document carries its trust level. Distinct from `user_documents` below. See §10.6. |
| `wallet_grants` | **Append‑only grant log** — the consent record. One row per (worker → company → purpose) the worker authorises: `purpose` (`payroll` \| `document`), optional `ref_id` (the `wallet_documents` id when sharing a document), `granted_at`, `revoked_at` (null = active), and evidence (`ip`, `user_agent`, `prompt_copy_version`). Never hard‑deleted — revoking sets `revoked_at`, so the history *is* the legal proof of consent. *(V1 wallet build — new.)* |
| `user_documents` | **Compliance** submissions: a worker's upload against a *company's* required document type (driven by their designation). Company‑linked via `document_library.company_id`. This is the compliance wallet (§7.14 / `my-documents`), **not** the owned Wallet — keep the two distinct. |

### Per‑company (granted by an accepted invitation)
| Table | Purpose |
|---|---|
| `companies` | Each staffing company (carries ABN, billing status, registration status). |
| `user_company_memberships` | The join: which user belongs to which company, and their `status` (active / invited / released / declined). |
| `user_details` | Company‑scoped profile for a member: their company role, contact, employment details. *(Holds **no** financial fields — bank/tax/super already live on the worker‑owned tables above; a company reaches them only through an active `wallet_grants` row.)* |
| `invitations` | A pending invite from a company to a worker (`pending_employee_join`), optionally carrying an `intended_group_id` (the department to auto‑assign on accept). |

### Workforce structure (per company)
| Table / concept | Client UI name | Purpose |
|---|---|---|
| `roles` (company‑scoped) | **Designations** | Job title (e.g. "Security Guard") that *carries compliance requirements*: linked document IDs, training IDs, and other tags. |
| `groups` | **Departments** | Operational teams / divisions. A worker can be assigned to a department; supervisors are scoped to departments. |
| `user_role`, `user_group` | — | Assignment joins (worker → designation, worker → department). |

### Scheduling & attendance
| Table / concept | Purpose |
|---|---|
| `roster_templates` + `roster_blocks` | A roster is a named schedule with **shift times** (day/night start/end, early offset) and **blocks**, each block being a repeating day pattern such as `['D','D','D','D','D','O','O']` (Day/Night/Off). |
| `user_roster` | Worker assigned to a roster. |
| `user_attendance` | Clock‑in/clock‑out records (with GPS), the source of truth for timesheets. |

### Tasks
| Table / concept | Purpose |
|---|---|
| `task_templates` (+ items) | Reusable task blueprints / checklists. |
| task instances | Concrete tasks spawned from a template, assigned to workers, with status (`completed` → awaiting approval → `verified`/`rejected`). |

### Compliance libraries (per company, can be forked from global)
| Table | Client UI name | Purpose |
|---|---|---|
| document library | **Documents** | Required document *types* (expiry rules, front/back, file upload). |
| information library | **Information** | Policies / info items workers must read. |
| training library | **Training** | Required training items. |

These three libraries are the menu that **Designations** pick from to define what a worker in that role must provide.

### Platform / global
| Table | Purpose |
|---|---|
| `platform_staff` | WhiteFleet internal accounts. |
| global templates | Platform‑managed document / role / task / inventory templates and information/training content that companies can **fork** into their own. |
| `platform_audit_log` | Every platform admin action. |
| billing tables | Subscriptions, packages, domains, transactions. |

---

## 6. The End‑to‑End Lifecycle

This is how a real company goes from zero to a worker getting paid — the spine that the feature sections hang off.

```
1. COMPANY SIGNS UP            (Platform side)
   Company registers (ABN, name, suburb, business type) → status pending_review.
   A WhiteFleet admin approves → billing active → company can log into Client app.

2. COMPANY SETS UP             (Client app, admin)
   a. Build the compliance libraries: Documents, Training, Information.
   b. Create Designations (roles) and attach required documents/training.
   c. Create Departments (groups) for sites/teams.
   d. Create Rosters (shift schedules with blocks/patterns).
   e. Create Task Templates for recurring checklists.

3. WORKER ONBOARDING           (Client invites → Worker accepts)
   a. Admin/supervisor invites a worker by email, OR browses the global Worker
      Pool and invites an available worker. The invite sets the access ROLE and
      (optionally) the DEPARTMENT to land in.
   b. Worker (Mobile) sees the invitation → Accept / Decline.
   c. On accept: membership becomes active, user_details created, and if the
      invite carried a department the worker is auto‑assigned to it. Without a
      department they appear in the admin's "unassigned" queue.

4. DAILY OPERATIONS            (Mobile does the work, Client watches live)
   a. Worker sees today's roster on Mobile.
   b. Worker clocks IN (GPS captured) → appears live on the Client clock‑in board.
   c. Worker completes assigned Tasks → marks them done.
   d. Worker clocks OUT → an attendance record is finalised.
   e. Admin/supervisor reviews completed tasks in Job Approvals → verify/reject.

5. COMPLIANCE                  (continuous)
   Each worker's required documents/training (driven by their Designation) are
   tracked. Workers upload via Mobile; the company sees status.

6. TIME & PAY                  (Client app, admin/accountant)
   Attendance records over a date range are summarised into a timesheet
   (hours + completed shifts per worker) and exported as CSV to the company's
   external payroll system. Pay rates live in that external system, not in V1.
```

---

## 7. Client App — Every V1 Feature

The Client app is the largest surface. Its V1 navigation is grouped into **Workforce, Operations, Payroll, Compliance**, plus Dashboard, Settings and Profile. Below is every shipped feature with its workflow. (Sections render conditionally by role — see §4.)

### 7.0 Dashboard
**Route:** `/dashboard` · **Who:** all company roles
The landing overview. KPI cards (total employees, today's workers clocked in, pending leaves), a weekly attendance chart, and a recent‑employees list. All figures are live aggregates pulled from the same endpoints the detailed pages use.

---

### Workforce

### 7.1 My Team
**Route:** `/employees` · **Who:** admin, supervisor
The management surface for the workers you manage. For a **supervisor** this is server‑scoped to their departments; for an **admin** it spans the company.

- **List** merges **pending invitations first** (shown as *Invited*, with resend/cancel) then **active members**, so the admin always sees onboarding state.
- **Invite Worker** (primary CTA) opens a wizard: email + name → **Access Role** (admin only: Worker / Supervisor / Admin) → **Department** (optional; auto‑assigned on accept). Posts to `POST /api/auth/invite-worker`.
- **Browse Worker Pool** (admin only) opens a sheet that searches the **global** opt‑in worker pool (`GET /api/auth/employer-worker-pool`) by name / skill / headline, and invites a worker in one click. The pool automatically excludes current members and platform staff.
- Each row links to the **Employee Detail** page.

> **Why the explicit role field matters:** earlier the role was inferred from the designation name (a designation literally containing "supervisor"). That was fragile — a designation like *Site Supervisor* would silently grant web access. V1 replaces inference with an explicit choice, and the server refuses to let a supervisor‑inviter grant elevated roles.

### 7.2 All Employees
**Route:** `/employees/all` · **Who:** admin only
The org‑wide directory of everyone in the company. Compact stats strip (Total · Active · Admins · Supervisors), searchable/filterable table by status and role. Read‑oriented; the management actions live on My Team.

### 7.3 Employee Detail
**Route:** `/employees/:id` · **Who:** admin (edit), supervisor (read)
Full profile for one worker: identity, department/designation, attendance history, tasks, documents/compliance status, financial details (bank/tax/super, when present). Admins can edit; supervisors are read‑only. *(The Inventory tab that previously appeared here is removed in V1 — inventory is out of scope, see §13.)*

### 7.4 Departments
**Route:** `/hrm/departments` · **Who:** admin only · **Server:** `groups`
CRUD for departments (operational teams / sites). A department groups workers and is the unit supervisors are scoped to. Used as the target of the invite's auto‑assignment and the basis for "My Team" scoping.

### 7.5 Designations
**Route:** `/hrm/designations` · **Who:** admin only · **Server:** `roles`
CRUD for job titles — **and this is where compliance requirements are defined.** A designation is created in a wizard whose second step is a **requirements picker**: select the **documents** and **training** (from the Compliance libraries, §7.13–7.15) plus other tags that a worker holding this designation must satisfy. Admins can also **import a WhiteFleet global designation template** (`fork/role`), which arrives with its requirements pre‑configured.

This is the mechanism that turns "what job does this worker do" into "what must this worker provide" — the compliance backbone.

### 7.6 Leaves
**Route:** `/hrm/leaves` · **Who:** admin (approve/reject); workers submit via Mobile
Leave management. Three data sets: all leave requests, the current user's own requests, and leave types. **Approval/rejection is admin‑only** (server‑enforced). Workers create requests from the Mobile app; admins action them here.

---

### Operations

### 7.7 Clock In / Out
**Route:** `/operations/clock-in-out` · **Who:** admin, supervisor (supervisor scoped to their team)
The live attendance board: who is clocked in, where (GPS), and since when. Backed by `team-attendance-today`. Admins can manually adjust attendance. This is the nerve centre during a working day — it reflects, in real time, the clock‑in/out actions workers take on Mobile.

### 7.8 Tasks
**Route:** `/operations/today-tasks` · **Who:** admin, supervisor
The day's tasks across the team with completion status. Tasks are instances spawned from Task Templates and assigned to workers; workers complete them on Mobile, and they surface here.

### 7.9 Job Approvals
**Route:** `/operations/job-approvals` · **Who:** admin, supervisor
The verification queue. When a worker marks a task complete it enters **awaiting approval**; a manager reviews and **verifies** or **rejects** it. Compact stats strip (Awaiting Approval · Verified · Rejected), bulk‑verify, and a per‑task detail drawer. Default filter is "awaiting approval" so the queue is actionable on open.

### 7.10 Task Templates
**Route:** `/resource-center/task-templates` · **Who:** admin only
CRUD for reusable task blueprints/checklists, which can be imported from WhiteFleet global templates (`fork/task-template`). Templates are what get instantiated into the per‑worker task instances seen in Tasks and Job Approvals. A recurring‑task engine can spawn instances on a schedule.

### 7.11 Rosters & Shifts
**Route:** `/roster` · **Who:** admin, supervisor
The schedule builder. (The old separate "Shifts" page is merged here — `/hrm/shifts` redirects to `/roster`.) A roster template has:
- **Shift times:** day start/end, night start/end, an early offset.
- **Blocks:** each block is a number of days and a **pattern** of `D` (day) / `N` (night) / `O` (off), e.g. `['D','D','D','D','D','O','O']` for a standard week.
Workers are assigned to a roster, which gives them a forward‑looking schedule that the Mobile app reads as "today's shift."

---

### Payroll

### 7.12 Holidays
**Route:** `/hrm/holidays` · **Who:** admin, supervisor
Manage company‑wide and public holidays (name, date, description), split into Upcoming / Past. Holidays inform scheduling and payroll context.

### 7.13 Timesheets & Payroll
**Route:** `/hrm/payroll` · **Who:** admin, accountant
**V1 payroll is an "external‑payroll" model (Option A).** WhiteFleet does **not** calculate pay or store rates. Instead it produces an accurate **timesheet summary** from attendance over a chosen date range — per worker: completed shifts and total logged hours — and a working **Export Timesheets (CSV)** button. The CSV is fed into the company's existing payroll provider, which owns rates, awards, breaks and tax. The page states this explicitly so expectations are clear: *"Raw hours from check‑in to check‑out. Break deductions and award rates are processed in your external payroll system."*

---

### Compliance

The three libraries below are the **menu of requirements** that Designations (§7.5) draw from. Each can be company‑created or **forked from a WhiteFleet global library**.

### 7.14 Documents
**Route:** `/compliance/documents` · **Who:** all except accountant
Define required document *types* — with rules for expiry, front/back capture, and file upload (e.g. "Driver Licence", "Police Check", "White Card").

**Canonical‑first creation (V1).** A company adds a document type through a single **search‑first "Add document"** flow: it searches the WhiteFleet **global catalogue** and picks the canonical type (a one‑tap fork that keeps `source_global_document_id`). Free‑typing a *custom* type is the escape hatch shown only after a search returns nothing, and a **duplicate guard** intercepts near‑matches ("WhiteFleet already has *Driver Licence* — import it instead?"). This is essential: only documents that keep the canonical link can be satisfied from a worker's Wallet (§10.6). Genuinely company‑specific documents remain as custom types, uploaded per company.

### 7.15 Information
**Route:** `/compliance/information` · **Who:** all except accountant
General information items workers must read (policies, procedures, site rules).

### 7.16 Training
**Route:** `/compliance/training` · **Who:** all except accountant
Required training items (e.g. "Safety Induction", "First Aid"). Workers complete these via Mobile; completion is tracked against their designation's requirements.

---

### Settings & Profile

### 7.17 Settings
**Route:** `/settings/general` · **Who:** admin only
Company configuration — profile (name, logo, ABN, address) and core preferences.

### 7.18 Profile
**Route:** `/profile` · **Who:** all
The logged‑in user's own account and profile.

---

## 8. Platform App — Every V1 Feature

The Platform app is WhiteFleet's internal "god mode." It is feature‑complete for V1. Navigation:

### 8.1 Overview / Dashboard
Platform‑level metrics: total companies, active subscriptions, registrations, worker‑pool size, revenue.

### 8.2 Companies
- **Companies** — every registered company, filterable by billing/registration status; drill into a company to see its users, invitations and billing.
- **Approvals** — companies in `pending_review`; approve or reject registration. Approval flips billing to active and unlocks the Client app for them.
- **Registration Leads** — people who started but didn't finish registration (follow‑up funnel).

### 8.3 Worker Pool
Every worker who has registered on WhiteFleet. The platform can toggle a worker's **`visible_to_employers`** flag — controlling whether companies can find them in the Client app's "Browse Worker Pool." This is the lever that curates the network asset.

### 8.4 Library (global templates)
Platform‑managed templates all companies can fork:
- **Documents**, **Role Templates**, **Task Templates**, **Inventory Templates**, **Information**, **Training**.
These are the "WhiteFleet standard" that gives a brand‑new company a working compliance/role/task setup on day one instead of a blank slate.

### 8.5 Communications
- **Platform Posts** — broadcast announcements to all companies.
- **Chats** — platform↔company support conversations.
- **Activities** — global activity feed.

### 8.6 Billing
- **Subscriptions** — each company's plan and status.
- **Packages** — plan tiers.
- **Domains** — custom‑domain assignments (white‑labelling hook).
- **Transactions** — payment history across companies.

### 8.7 Account
- **Audit Log** — every platform admin action (super admin).
- **Profile**, **Settings**.

---

## 9. Mobile App — Role & Planned V1 Features

> **Status:** The Mobile app (`mobile/`, a Vite + React 19 mobile web app) is **scaffolded but not production‑ready**. It is documented here because it is **half of the business model** — the Client app invites and oversees, but **the worker lives in the Mobile app**, and the server endpoints that power it already exist. This section is the V1 specification for that surface.

### The Mobile app's role
The Mobile app is the **worker's companion and the worker's data wallet.** It is the only surface a worker uses. Everything the Client app "sees about a worker" originates from actions the worker takes here (accepting an invite, uploading a document, clocking in, completing a task). Crucially, because a worker is a **global** entity (§2, §5), one Mobile account can hold memberships in several companies and switch between them.

### Planned V1 screens & workflows
(Folders already scaffolded under `mobile/src/features/`, each backed by a live server endpoint.)

| Screen | Workflow | Server endpoint(s) |
|---|---|---|
| **Auth / Sign‑up** | Worker registers on WhiteFleet (owns their own account, unlike admin‑created accounts). On sign‑up they get a platform profile that can be made visible to employers. | mobile sign‑in/up |
| **Invitations** | Worker sees pending company invitations → **Accept / Decline**. Accepting creates the membership (and auto‑assigns the department if the invite carried one). | `POST /accept-company-invitation`, `POST /decline-company-invitation` |
| **Home (Today)** | Dashboard: today's shift, attendance status, tasks due. | `employee-work-context`, `attendance-status` |
| **Schedule** | The worker's roster — which shifts on which days, derived from their assigned roster template's blocks/patterns. | roster‑schedule |
| **Clock In / Out** | GPS‑verified check‑in and check‑out; this is what populates the Client's live clock‑in board and the timesheet totals. | `POST /mobile-attendance-check-in`, `POST /mobile-attendance-check-out`, `POST /mobile-sign-in-location` |
| **Tasks** | The worker's assigned tasks; complete them and (where required) upload completion files. Completed tasks flow to Client Job Approvals. | `tasks/instances/mine`, task completion upload |
| **Wallet — Personal** | The worker's own profile details (name, contact, address). Worker‑owned. | `GET/PATCH employee-profile-details` |
| **Wallet — Bank** | The worker's owned bank account (account name, BSB, account number, bank). | `GET/PATCH employee-financial-details` |
| **Wallet — Tax & Super** | The worker's owned TFN/ABN and super fund/member number. | `GET/PATCH employee-financial-details` |
| **Wallet — Documents & licences** | Add and hold owned documents (visa/right‑to‑work, driver licence, certs) picked from the WhiteFleet **catalogue**; fill the fields and attach a file. Each shows its **verification badge** (AI‑checked / Verified). When a company requires a matching type, the worker **shares** it to satisfy the requirement (no re‑upload). Worker‑owned, follows the worker between companies. See §10.6. | `GET /wallet/document-catalogue`, `GET/POST/DELETE /wallet/documents`, `POST/DELETE /wallet/grants/document/:walletDocumentId/:companyId` |
| **Wallet — Sharing centre** | The control panel for the business model: per company, the worker **grants** access to a *purpose* (payroll = bank/tax/super; or an individual document) and can **revoke** any time. One simple toggle per purpose. The company then reads the worker's **live** values; revoke and they vanish. Because grants are live, editing the wallet updates every company the worker has shared with — no re‑share step. | `GET /wallet/grants`, `POST /wallet/grants/payroll`, `DELETE /wallet/grants/payroll/:companyId` |
| **Compliance Documents** | Per‑company *required* documents driven by the worker's designation, with submission status (missing/pending/approved/rejected/expiring/expired). This is compliance, distinct from the owned Wallet documents above. | `my-documents`, `my-documents/upload` |
| **Compliance** | See, per company, which documents/training the worker's designation requires and their current status. | `my-compliance` |
| **Training** | Complete required training items and mark them done. | `my-training`, `my-training/:id/complete` |
| **Earnings** | Summary of the worker's logged hours/earnings (informational; pay itself is external). | payroll/attendance reads |
| **Profile** | The worker's own global profile and per‑company context. | `employee-profile`, `employee-profile-details` |
| **Notifications** | Alerts: new invitation, new shift, new task, document expiry. | (notifications) |
| **Chat** | Team messaging (scaffolded). | (social/chat) |

### Why it's safe to ship Client + Platform first
The invite/accept handshake is designed so the company side is fully usable before Mobile ships: invited workers appear as **Invited** in the Client app, and the moment the Mobile accept flow goes live they flip to **Active** with no change on the company side. Until then, accept can be exercised directly against the server endpoint for testing/onboarding.

---

## 10. The Critical Cross‑App Handshakes

These four flows are where the surfaces connect. Understanding them is understanding WhiteFleet.

### 10.1 Invite → Accept (the heart of the product)
```
CLIENT (admin/supervisor)                SERVER                         MOBILE (worker)
  Invite by email OR pick from   ─────►  POST /invite-worker
  the global Worker Pool.                creates invitation
  Sets access role + (optional)          (status pending_employee_join,
  department.                            carries intended_group_id)
                                                   │
  Worker shows as "Invited" ◄────────────────────┘
  in My Team.
                                         POST /accept-company-     ◄───  Worker taps Accept
                                         invitation                       on the invitation.
                                         • membership → active
                                         • user_details created
                                         • if intended_group_id →
                                           auto‑assign department
                                         • platform visibility off
  Worker flips to "Active" ◄──────────── (no admin action needed)
```
If no department was set, the worker lands in the admin's **unassigned queue** (`GET /workers/unassigned`) to be placed via `POST /workers/:id/assign-departments`.

### 10.2 Designation → Compliance requirements
A **Designation** (role) links to specific **document** and **training** library items. Assigning a designation to a worker therefore *defines what that worker must provide*. The worker sees those requirements in the Mobile Compliance screen; the company sees status on the Employee Detail page. Libraries can be forked from the Platform's global libraries so requirements are consistent across companies.

### 10.3 Roster → Attendance
A worker assigned to a **roster** has a forward schedule (blocks/patterns + shift times). The Mobile app reads this as "today's shift"; the worker **clocks in/out** against it; each clock cycle writes a **`user_attendance`** record. The Client's live board reflects this in real time.

### 10.4 Attendance → Timesheets → External Payroll
Over a date range, `user_attendance` records are summarised per worker into **completed shifts + total hours** (`GET /payroll-summary`), shown on Timesheets & Payroll and exported as **CSV**. That CSV is the boundary: WhiteFleet hands raw, accurate time to the company's external payroll system, which owns rates and produces actual pay.

### 10.5 Wallet → Grant → Read‑through (the worker‑owns‑their‑data handshake)
This is the flow that makes the §2 business model literally true: the worker owns the data once, a **grant** authorises a company, and the company reads the worker's **live** values filtered to its active grants. **Own it · grant it · read through it** — no per‑company copy, no "re‑share."
```
MOBILE (worker)                         SERVER                          CLIENT (company)
  Edits owned Wallet           ─────►  users_bank_details / _tax_information
  (bank, tax, super, docs).            / wallet_documents updated
                                       (lives once, on the person)
                                                  │
  Sharing centre → one toggle           POST /wallet/grants/payroll
  "Share payroll details with   ─────►  • append a `wallet_grants` row
  Acme?" → confirm.                       (purpose=payroll, granted_at,
                                          IP/UA + prompt-copy evidence)
                                                  │
                                        Company read resolves            Sees the LIVE shared
                                        the owned financials      ◄────  fields because an active
                                        WHERE an active grant exists      grant exists; marked
                                                  │                       "shared by worker".
  Worker edits bank later.      ─────►  Live value changes → every       Company automatically
                                        active grant sees it.      ────►  reads the new value.
                                                  │                       (No re‑share.)
  Worker revokes.               ─────►  DELETE /wallet/grants/payroll/:companyId
                                        • set wallet_grants.revoked_at
                                          (row kept = the audit trail)
                                        Read‑through now excludes it ──►  Access gone immediately.
```
**Why it matters:** a company never owns the worker's wallet data — it gets a **live read it was explicitly granted**, and the append‑only `wallet_grants` log is the legal proof of who was authorised, when, and until when. Worker control and revocation are enforced by the data model, not by policy. *(The company exports granted payroll values into its external payroll system at read time — V1 stores no second copy of that sensitive data.)*

### 10.6 Documents — canonical identity, verification & the Wallet↔Compliance bridge

Documents are the heart of the Wallet, and they carry three hard problems that V1 must solve, not defer: **identity** (does "Driver Licence" mean the same thing everywhere?), **trust** (can a company believe a document it didn't collect?), and **reuse** (does the worker upload once, or once per company?). This section is the authoritative explanation of how all three are handled. It assumes the grant model of §10.5.

#### Two kinds of "document" — keep them distinct

| | **Compliance document** (`user_documents`) | **Wallet document** (`wallet_documents`) |
|---|---|---|
| Origin | Company *requires* it (via a designation) | Worker *owns* it, added to their Wallet |
| Scope | Company‑siloed (one upload per company) | Global to the worker, shared by grant |
| Trust | Each company re‑verifies | Verified **once**, trust travels |

The V1 goal is for the second to **satisfy** the first: a company's requirement is met by the worker sharing a Wallet document, instead of re‑uploading into a silo. Compliance becomes a *view over shared Wallet documents*, with the per‑company upload kept only as the fallback for custom types (below).

#### Problem 1 — Identity: one canonical type, matched by ID, never by name

Every reusable document type has **one canonical identity**: a `document_library` row with `global = true`, curated by WhiteFleet in the Platform Library (§8.4). The displayed name is only a label; **all matching is by the canonical ID.**

The existing fork machinery already carries this ID across parties:
- A company's required document is a **fork** of a global row and keeps `source_global_document_id` → the canonical ID.
- A Wallet document references that **same** global row (`wallet_documents.document_library_id`).

```
Global "Driver Licence" (id 42, wallet_eligible)
   ├── Company A's requirement → source_global_document_id = 42
   ├── Company B's requirement → source_global_document_id = 42
   └── Worker's Wallet document → document_library_id = 42

Match:  company_requirement.source_global_document_id == wallet_document.document_library_id   → 42 == 42 ✓
```

So when Company B requires Driver Licence, the system finds the worker's existing Wallet document **by ID** and offers to share it — no re‑upload, no dependence on names lining up. Company B may even *label* its requirement "Driver Licence (original)"; the label is cosmetic, the ID (42) is what matches.

#### Problem 1b — Preventing fragmentation (the most likely way this breaks)

Identity only holds if companies don't accidentally **re‑create** a canonical type as a custom one (a free‑typed "Driver Licence" has `source_global_document_id = null` → it matches nothing → the Wallet silently fails for every role using it). Because "create" is easier than "import," this would happen constantly. V1 prevents it with a layered defense:

1. **Search‑first "Add document" (primary).** One action, not two. It opens a search over the global catalogue; picking a result one‑tap‑forks it (keeps the canonical link). "Create a company‑specific document" appears **only** after a search returns nothing, framed as the exception. The correct path is now the *easiest* path.
2. **Duplicate guard (secondary).** If a user still types a name that fuzzy‑matches a canonical type, the system intercepts — *"WhiteFleet already has Driver Licence — import it instead?"* — with **Import** as the default and "create anyway" as the quiet secondary.
3. **Platform merge (heal).** WhiteFleet staff can merge a stray custom into its canonical type (re‑pointing `source_global_document_id` and migrating submissions), and **promote** a popular custom into the global catalogue so it becomes canonical for everyone.

The data model already distinguishes the two states (`source_global_document_id != null` ⇒ canonical‑linked; `null` ⇒ custom), so the rule is concrete and enforceable.

#### Problem 2 — Trust: who verifies a Wallet document?

A shared document is only useful if a company can rely on it without re‑checking. V1 verifies **once, at the WhiteFleet (Platform) level**, so trust travels with the worker across every company — this is the network asset. Each `wallet_documents` row carries a `verification_status`:

```
unverified ──► pending ──►  ai_verified ──────────────────────────► (trusted)
                   │             │
                   │             └─ low confidence / mismatch ─► needs_review ──► verified  (human, trusted)
                   │                                                          └─► rejected  (worker re‑uploads)
                   └─ clearly wrong/blank ─────────────────────────────────────► rejected
```

- **AI first pass (the cheap, scalable default).** On upload, the document image is checked by a vision model (V1 target: **Claude Haiku** — cheapest capable, fractions of a cent per document, so thousands of workers × several documents stays in the low tens of dollars). It confirms the file *is* the claimed type, extracts key fields (number, expiry, name), checks them against what the worker entered, rates legibility, and flags obvious tampering. High‑confidence matches become `ai_verified`; anything doubtful routes to a human queue.
- **Human exception queue (Platform).** WhiteFleet staff review only the `needs_review` items and set `verified` or `rejected`. Volume stays small because AI clears the bulk.
- **Honest limit.** AI verification establishes *plausibility and consistency* — "this is a legible, matching Driver Licence" — **not** government‑registry authenticity. True authentication against an authority (e.g. the AU Document Verification Service) is a **future paid integration**; until then the verified badge means "WhiteFleet‑checked," which is the right, affordable V1 bar.

Every surface that shows a shared document shows its badge (AI‑checked / Verified / Pending), so a company always knows the trust level of what it's relying on.

#### Problem 3 — Custom documents (the unavoidable long tail)

Some requirements are genuinely company‑specific (e.g. "Acme Site Induction", "Company NDA"). These have no canonical identity and no other company would reuse them, so they are **not** Wallet documents:
- They use the **existing compliance flow** — the worker uploads directly for that company (`user_documents`).
- They are company‑verified (there's no one else to trust them).
- If many companies independently create the same custom, the Platform **promotes** it to canonical (Problem 1b, step 3), after which it joins the Wallet world.

So V1 runs a clean **two‑tier** system: **canonical** documents (catalogue‑backed, ID‑matched, verified once, Wallet‑shared) and **custom** documents (company‑local, per‑company upload). The guardrails push as much as possible into the first tier; the second tier is the honest fallback.

#### The end‑to‑end document lifecycle (V1)

```
1. WhiteFleet curates the global catalogue (Platform Library) and flags wallet_eligible types.
2. Worker adds a document to their Wallet (search catalogue → fill fields → upload file).
3. AI verifies it (ai_verified) or routes it to the Platform human queue (→ verified / rejected).
4. A company assigns a designation; its required documents are forked from the catalogue
   (canonical IDs), thanks to the search‑first Add flow.
5. The system matches each requirement to the worker's Wallet by canonical ID.
   • match found  → worker taps "Share" (a wallet_grants row, purpose='document') → requirement MET,
                    company sees the LIVE document + its verified badge, no re‑upload, no re‑verify.
   • no match     → worker adds it to the Wallet (step 2), which then satisfies the requirement.
   • custom type  → worker uploads directly for that company (legacy compliance flow).
6. Worker can revoke any share at any time; the company loses access immediately, the grant log remains.
```

**This is the business model made real for documents:** upload once, verified once, reused everywhere by the worker's consent — with companies never holding a credential the worker didn't deliberately share.

---

## 11. Server & API Reference

**Stack:** Node.js + Express, Prisma ORM, PostgreSQL via Supabase, Supabase Auth (JWT). One API serves all three frontends. Multi‑tenant isolation is by `company_id`, resolved per request from the authenticated actor.

**Modules** (`server/src/modules/`): `auth` (the bulk of company + worker logic), `resource-center` (designations/roles, departments/groups, rosters, tasks, inventory — generic `:kind` controller), `documents`, `content-libraries` (information/training), `compliance-automation`, `platform`, plus `finance`, `social`, `operations-posts`, `calendar`, `wf-cloud` (these last few back deferred/out‑of‑scope features — see §13).

**Representative endpoints by area** (not exhaustive):

| Area | Key endpoints |
|---|---|
| Onboarding | `POST /invite-worker`, `POST /invite-by-email`, `POST /invite-existing-user`, `GET /company-invitations`, `POST /resend-invitation`, `POST /accept-company-invitation`, `POST /decline-company-invitation`, `GET /employer-worker-pool` |
| Team & departments | `GET/POST /team-users`, `GET/PATCH/DELETE /team-users/:id`, `GET /workers/unassigned`, `POST /workers/:id/assign-departments`, `GET /workers/:id/departments` |
| Designations / departments / rosters / tasks | `resource-center` `:kind` CRUD (`roles`, `groups`, `rosters`, `tasks`, `users`); `GET /roster-schedule`; `GET /roles/templates` + `POST /fork/role`; `POST /tasks/:templateId/instances`; `GET /tasks/instances/all|mine`; `POST /tasks/engine/run-now` |
| Attendance | `POST /mobile-attendance-check-in`, `POST /mobile-attendance-check-out`, `GET /attendance-status`, `GET /team-attendance-today`, `GET/POST/PATCH/DELETE /team-attendance` |
| Compliance (worker) | `GET /my-documents`, `POST /my-documents/upload`, `GET /my-compliance`, `GET /my-training`, `POST /my-training/:id/complete` |
| **Wallet (worker‑owned)** | `GET/PATCH /employee-profile-details`, `GET/PATCH /employee-financial-details`; `GET /wallet/document-catalogue`, `GET/POST/DELETE /wallet/documents`; `GET /wallet/grants`, `POST /wallet/grants/payroll`, `DELETE /wallet/grants/payroll/:companyId` (+ `…/grants/document/:walletDocumentId/:companyId` for document shares). *(The `/wallet/*` routes + the `wallet_documents` and `wallet_grants` tables are the V1 wallet build; financials already live on `users_bank_details`/`users_tax_information` — see §10.5.)* |
| Leaves | `GET/POST /leave-requests`, `PATCH /leave-requests/:id/approve|reject`, `GET/POST/PATCH/DELETE /leave-types` |
| Holidays | `GET/POST/PATCH/DELETE /holidays` |
| Payroll | `GET /payroll-summary` |
| Compliance libraries | `documents` CRUD, `content-libraries` `:kind` CRUD, `fork/document`, `fork/task-template` |
| Company / platform | `POST /register-company`, `GET/PATCH /company-profile`, `POST /registration-lead`, plus the `platform` module for companies/approvals/worker‑pool/billing/audit |

---

## 12. Technology Stack

| Surface | Stack |
|---|---|
| Client app | React + TypeScript + Vite, Tailwind, shadcn/ui. Custom hooks (`useApiQuery`, `useRole`, `useCompany`, `useDepartmentScope`). Code‑split routes via `lazy()`. |
| Platform app | React + TypeScript + Vite, Tailwind, shadcn/ui (same design system). |
| Mobile app | Vite + React 19 mobile web app (tab‑bar + company‑shell layout). Scaffolded. |
| Server | Node.js + Express + Prisma + PostgreSQL (Supabase) + Supabase Auth. |

**One important client convention:** the API client auto‑unwraps the server's `{ success, data }` envelope and returns the bare payload. Pages type queries as `useApiQuery<T[]>` and guard with `Array.isArray(...)` — do **not** read `.data` a second time (that was a recurring bug source and is now fixed across V1 pages).

---

## 13. Explicitly Out of V1 Scope

These exist in the codebase, in older docs, or as server modules, but are **deliberately not part of V1**. They are hidden from navigation and (for the Client) removed from the router so deep links redirect to the dashboard. Do not treat their absence as a regression.

| Area | Status / note |
|---|---|
| **Finance** (invoices, sales, expenses, income, accounts, balance sheet, cash flow) | Removed from Client nav & routes. Server `finance` module exists but is not surfaced. Future phase. |
| **Communications** (team chat, social feed, calendar, notes) | Removed from Client nav & routes. Future phase. (Basic chat is scaffolded on Mobile only.) |
| **Inventory / equipment** (templates, items, assignment, low stock, products) | Removed from Client nav & routes; the Employee Detail inventory tab is removed. Server support exists (`resource-center` `inventory` kind) but unsurfaced. Future phase. |
| **Compliance Automation flows** | Server module exists (`compliance-automation`); the automated multi‑step workflow UI is **not** in V1. V1 compliance is the libraries + designation requirements, tracked manually. |
| **In‑app payroll calculation / payslips / rates** | V1 is external‑payroll (timesheet CSV export only). Rate calc, overtime, awards, payslips = external system / future phase. |
| **Job marketplace** (employers post jobs, workers apply, placement commission) | The end‑state of the flywheel (§2). Not built. Future phase. |
| **Email/SMS delivery, payment gateway, custom fields, white‑label domains (live)** | Placeholders / platform‑side only. Not part of Client V1. |

> **In V1 scope (correction):** the **worker Wallet + grant‑based sharing** (§5, §9, §10.5) *is* part of V1 — it is the mechanism behind the business model (§2), not a future‑phase feature. The wallet ships **full**: the document **catalogue**, owned **documents**, owned **payroll details**, and the **grant/revoke** sharing engine (live read‑through). Sequencing within the build ships the **payroll** grant first, then **document** grants (same machinery). Deferred beyond V1: the **marketplace** that the network ultimately enables. The Client (company) app must be updated to read worker financial fields **live through an active grant** (today the company side has no financial access to lock down — the grant becomes the *only* path to it).
>
> **Documents in V1 (§10.6) also ship as part of this scope:** canonical‑first creation (search‑first Add + duplicate guard), ID‑based Wallet↔compliance matching via `source_global_document_id`, **AI‑first verification** (Claude Haiku) with a Platform human exception queue, verified badges everywhere, and the custom (per‑company) fallback. Deferred to a later phase *within documents*: the Platform **merge/promote** tooling and **government‑registry authentication** (e.g. AU DVS). Whether **training** becomes a portable Wallet credential (the documents’ sibling) is an open product decision; other forkable modules (task templates, inventory, designations‑as‑entities) keep only the existing import‑first convenience — they have no cross‑party match to protect.

> The older root‑level `understanding.md` describes the *full ambition* (all of the above included) and predates the V1 scoping. **This document supersedes it for V1.** Where they disagree, trust this one.

---

## 14. Deployment Status & Readiness

| Surface | V1 readiness |
|---|---|
| **Server** | Ready. Compiles clean (`tsc --noEmit`), all V1 endpoints implemented. Note: server changes require a restart to take effect. |
| **Client app** | Ready / deployable. Typechecks clean, production build passes. Nav scoped to the four V1 groups; out‑of‑scope routes removed. |
| **Platform app** | Ready / deployable. Full company/worker/library/billing/audit feature set present. |
| **Mobile app** | Not yet shippable. Scaffolded with the V1 screen set (§9), backed by existing server endpoints. The next major build effort. |

**Recommended pre‑deploy validation:** one end‑to‑end smoke test with real data through the spine of §6 — invite → accept → roster → clock‑in → task → job approval → timesheet CSV export — since the worker‑facing legs depend on the Mobile app or direct endpoint calls until Mobile ships.

---

*WhiteFleet V1 Understanding — generated from a direct read of the current `client/`, `platform/`, `mobile/` and `server/` source. Scope: Version 1 only. Future‑phase features are intentionally excluded and listed in §13.*
