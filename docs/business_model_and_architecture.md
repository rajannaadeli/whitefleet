# WhiteFleet — Business Model & Architecture Reality Check

---

## 1. The Real Business Model

This is NOT a simple B2B SaaS. Here's the actual strategy:

```
┌─────────────────────────────────────────────────────────────────────┐
│                    THE WHITEFLEET FLYWHEEL                          │
│                                                                     │
│   STEP 1: Give free software to staffing companies (clients)       │
│           → They use it to manage their workers                    │
│                                                                     │
│   STEP 2: Workers register on WhiteFleet via mobile app            │
│           → Their profile, documents, certifications stored        │
│           → Workers OWN their data (wallet concept)                │
│                                                                     │
│   STEP 3: Build the largest worker pool in AU mining/services      │
│           → Workers stay with WhiteFleet, not any single company   │
│           → Workers can be shared across multiple companies        │
│                                                                     │
│   STEP 4: WhiteFleet BECOMES the marketplace                      │
│           → Employers post jobs directly                           │
│           → Workers browse & apply                                 │
│           → WhiteFleet earns commission on placements              │
└─────────────────────────────────────────────────────────────────────┘
```

### Key insight: The product is NOT the software. The product is the WORKER NETWORK.

The software is the distribution mechanism to get workers registered.

---

## 2. What This Means for Data Architecture

### Workers are GLOBAL entities, not company-owned

```
┌──────────────────────────────────────────────────────────────────┐
│  WORKER (Global - users table)                                    │
│  ├── Profile (name, email, phone)                                │
│  ├── Documents Wallet (user_documents - WORKER-OWNED)            │
│  ├── Training Records                                            │
│  ├── Platform Profile (worker_platform_profiles)                 │
│  │    ├── visible_to_employers: boolean                          │
│  │    ├── headline, skills, availability_note                    │
│  │    └── This is the "job seeker" profile                       │
│  │                                                               │
│  ├── Company Membership 1 (user_company_memberships)             │
│  │    ├── company_id: "mining-co-xyz"                            │
│  │    ├── status: active                                         │
│  │    └── user_details (company-scoped: role, pay, etc.)         │
│  │                                                               │
│  ├── Company Membership 2 (user_company_memberships)             │
│  │    ├── company_id: "security-services-abc"                    │
│  │    ├── status: active                                         │
│  │    └── user_details (company-scoped)                          │
│  │                                                               │
│  └── NO company? → Still in the worker pool, browsing jobs       │
└──────────────────────────────────────────────────────────────────┘
```

---

## 3. The Correct Invite & Onboarding Flow

### What the Client App CURRENTLY does (WRONG):

```
Admin clicks "Add Employee" → Enters name, email, password, all details
→ Creates Supabase auth user → Creates DB user → Creates membership
→ Worker is fully created BY the admin
```

This is wrong because:
- Admin creates the account and password (worker doesn't own it)
- Admin enters all details (worker should self-service)
- Worker data is tied to this company from creation
- No consent step — data is just given to the company

### What it SHOULD do (CORRECT):

```
SCENARIO A: Worker is NOT yet on WhiteFleet
─────────────────────────────────────────────
1. Admin enters worker's email (or phone) in "Invite Worker" form
2. System sends invite link (email/SMS)
3. Worker clicks link → Opens mobile app (or Play Store if not installed)
4. Worker registers on WhiteFleet: fills own profile, uploads docs
5. Worker sees: "Company X invited you — share your profile? [Accept/Decline]"
6. Worker accepts → Membership created, company sees their data

SCENARIO B: Worker is ALREADY on WhiteFleet  
─────────────────────────────────────────────
1. Admin searches the worker pool or enters email in "Invite Worker"
2. System creates invitation record (status: pending_employee_join)
3. Worker gets notification in mobile app
4. Worker sees: "Company Y wants you to join — share documents? [Accept/Decline]"
5. Worker accepts → Membership created, company sees their data
```

---

## 4. Server Audit — What ALREADY EXISTS

> [!TIP]
> Your server already supports most of the correct flow. The gap is primarily in the CLIENT APP UI.

### ✅ Server endpoints that already work:

| Endpoint | What it does | Status |
|----------|-------------|--------|
| `POST /auth/team-users` | Creates a new user + Supabase auth + membership (the "old" manual way) | ✅ Works but wrong for the invite model |
| `POST /auth/invite-existing-user` | Creates an `invitations` record for an existing WhiteFleet user. No account creation — just a `pending_employee_join` invite | ✅ **This is the correct flow for Scenario B** |
| `POST /auth/accept-company-invitation` | Worker accepts invite → creates `user_company_memberships` + `user_details` for that company | ✅ **This is the accept step** |
| `GET /auth/team-users` | Lists all workers who are members of a company (via `user_company_memberships`) | ✅ Works |
| `GET /auth/team-users/:id` | Gets worker detail (scoped to company) | ✅ Works |
| `PATCH /auth/team-users/:id` | Updates worker detail within company scope | ✅ Works |
| `DELETE /auth/team-users/:id` | Removes membership (soft delete) | ✅ Works |
| `GET /auth/search-employer-worker-pool` | Company admin searches the global worker pool | ✅ **Workers who opted in** |

### ✅ Worker Platform Profile system:

| Feature | Status |
|---------|--------|
| `worker_platform_profiles` table | ✅ Exists with `visible_to_employers`, `headline`, `skills`, `availability_note` |
| Platform can toggle worker visibility | ✅ `setWorkerVisibilityForPlatform()` |
| Workers auto-get platform profile on mobile sign-up | ✅ `syncWorkerPoolProfileForMobileJobSeeker()` |
| When worker accepts invite → visibility set to `false` | ✅ In `acceptCompanyInvitation()` |

### ⚠️ What's MISSING from the server:

| Feature | What's needed |
|---------|---------------|
| Send invite to non-WhiteFleet email | Currently `POST /auth/team-users` creates the account for them. Need a "send email invite" that just sends the link without creating auth |
| Deep link for invite | A URL format like `whitefleet://invite?token=xxx` that the mobile app handles |
| Document sharing consent | No explicit "share document X with company Y" endpoint yet — `acceptCompanyInvitation` creates the membership but doesn't handle granular doc sharing |
| Job posting/marketplace | Not built yet (Phase 2+) |

---

## 5. What Needs to Change in the Client App

### The People Module — Before vs After

**CURRENT (`add-employee-page.tsx` — 19KB):**
- Big form: first name, last name, email, **password**, role, phone, DOB, gender, address, emergency contact, job type, medical condition, incident history
- Calls `POST /auth/team-users` → creates everything on the spot
- **This is the WRONG flow for the business model**

**WHAT IT SHOULD BE:**

The "People" section needs TWO workflows:

#### Workflow 1: "Invite Worker" (PRIMARY)
```
┌─────────────────────────────────────────┐
│  Invite Worker                          │
│                                         │
│  Email: [worker@email.com        ]      │
│  Phone: [+61412345678            ]      │
│  Role:  [User ▼]                        │
│                                         │
│  [Search Worker Pool] [Send Invite]     │
│                                         │
│  ── OR ──                               │
│                                         │
│  Browse Worker Pool                     │
│  ┌─────────────────────────────────┐    │
│  │ John Smith  ★ Mining  Available │    │
│  │ Jane Doe    ★ Security          │    │
│  │ [Invite]    [Invite]            │    │
│  └─────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

- If email matches existing WhiteFleet user → `POST /auth/invite-existing-user`
- If email doesn't match → send invite email (worker must register via mobile app)
- Worker pool tab → `GET /auth/search-employer-worker-pool` → browse & invite

#### Workflow 2: "Add Employee Manually" (SECONDARY — keep for admin convenience)
- Keep the existing form but label it as "Quick Add (Admin creates account)"
- This is useful for bulk onboarding where the admin is sitting with the worker

### Employee List — Shows invite status

```
┌──────────────────────────────────────────────────────────────────┐
│ Workers                                          [Invite Worker] │
│                                                                  │
│ Name          Email              Status      Compliance   Role   │
│ John Smith    john@gmail.com     ✅ Active    85%         Guard  │
│ Jane Doe      jane@gmail.com     ⏳ Invited   —           User   │
│ Bob Wilson    bob@gmail.com      ✅ Active    100%        Super  │
└──────────────────────────────────────────────────────────────────┘
```

Invited workers (status = `pending_employee_join` in invitations table) should show as "Invited" with a resend option.

---

## 6. Practical Impact on Your 3-4 Day Sprint

> [!IMPORTANT]
> Don't try to build the full marketplace flow in 3-4 days. But DO make sure the invite flow works correctly — it's the CORE of the business model.

### What to prioritize for the demo:

| Priority | Feature | Why |
|----------|---------|-----|
| 🔴 P0 | **Invite Worker** button that calls `POST /auth/invite-existing-user` | Core business flow |
| 🔴 P0 | **Employee list** showing both active members AND pending invitations | Client needs to see the invite status |
| 🔴 P0 | Workers list pulls from `user_company_memberships` correctly | Already wired to `GET /auth/team-users` |
| 🟠 P1 | **Worker Pool search** — admin can browse global workers and invite them | Uses existing `GET /auth/search-employer-worker-pool` |
| 🟠 P1 | Keep "Add Employee" as secondary option | Backward compatibility, useful for demos |
| 🟡 P2 | Deep link handling in mobile app | Complex, needs mobile app work |
| 🟡 P2 | Document sharing consent flow | Needs new UI on mobile side |
| ⚪ P3 | Job marketplace (posting/applying) | Future phase entirely |

### What this means for your client conversation:

> "The invite flow is built and working on the server side. The client app has the invite infrastructure. For the demo, I can show:
> 1. Admin invites a worker by email
> 2. Worker appears as 'Invited' in the list
> 3. Once the worker accepts (via mobile app), they show as 'Active'
> 4. Admin can also search the worker pool to find available workers
>
> The mobile app acceptance screen and deep linking will be in the next sprint."

---

## 7. Architecture Summary

```mermaid
graph TB
    subgraph "CLIENT APP (Company Admin)"
        A[Invite Worker<br/>by email/phone] --> B{User exists<br/>on WhiteFleet?}
        B -->|Yes| C[POST /auth/invite-existing-user]
        B -->|No| D[POST /auth/team-users<br/>creates account]
        E[Browse Worker Pool] --> F[GET /auth/search-employer-worker-pool]
        F --> C
    end
    
    subgraph "SERVER"
        C --> G[Creates invitation<br/>status: pending_employee_join]
        D --> H[Creates user + auth +<br/>membership + invitation]
    end
    
    subgraph "MOBILE APP (Worker)"
        G --> I[Worker sees notification]
        I --> J{Accept?}
        J -->|Yes| K[POST /auth/accept-company-invitation]
        K --> L[Creates membership +<br/>user_details for company]
        J -->|No| M[Invitation declined]
    end
    
    subgraph "PLATFORM (Super Admin)"
        N[Worker Pool Management]
        O[Company Management]
        P[Toggle worker visibility]
    end
```

---

## 8. Key Takeaway

The server is architecturally ready for this business model. The critical work items are:

1. **Client App**: Replace "Add Employee" with "Invite Worker" as the primary CTA
2. **Client App**: Add Worker Pool browsing for admins  
3. **Client App**: Show invite status in employee list
4. **Mobile App**: Show pending invitations and accept/decline UI (future sprint)
5. **Mobile App**: Worker wallet/document management (future sprint)

**For your 3-4 day sprint**: Items 1-3 are achievable. Items 4-5 require mobile app work.
