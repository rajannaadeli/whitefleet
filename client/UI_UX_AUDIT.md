# WhiteFleet Client — UI/UX Audit & Implementation Plan
> Based on the Gold Standard UX Prompt.
> Prepared: 2026-06-11

---

## 1. APPLICATION MAP

| Route | Page | Primary Action | Form Fields |
|---|---|---|---|
| /dashboard | Dashboard | — | — |
| /employees | Employees List | Invite employee | 6 fields (name, email, phone, role, dept, designation) |
| /employees/:id | Employee Detail | Edit profile | 10+ fields |
| /departments | Departments | Create dept | 5 fields (name, notes, status, assignment, tags) |
| /designations | Designations | Create designation | 4 fields |
| /attendance | Attendance | Manual edit | 5 fields |
| /leaves | Leaves | Apply/approve leave | 5 fields |
| /holidays | Holidays | Add holiday | 3 fields |
| /shifts | Shifts | (read-only + assign) | N/A |
| /payroll | Payroll | — | — |
| /clock | Clock In/Out | Check in | 1 action |
| /tasks | Today Tasks | Create task | 8+ fields |
| /task-templates | Task Templates | Create template | 10+ fields (complex: custom fields, completion rules, payment) |
| /job-approvals | Job Approvals | Approve/reject | 1 action |
| /roster | Roster Builder | Create roster | 12+ fields (complex: name, code, location, shift times, geo, blocks, workers) |
| /documents | Documents Library | Add document | 8 fields |
| /training | Training Library | Add training | 3 fields |
| /information | Information Library | Add info | 3 fields |
| /compliance | Compliance Automation | Create flow | 5+ fields |
| /products | Inventory Products | Create template + item | 6 fields |
| /expenses | Expenses | Add expense | 6 fields |
| /income | Income | Add income | 5 fields |
| /invoices | Invoices | Create invoice | 8+ fields |
| /social | Social Feed | Create post | 3 fields |
| /chat | Team Chat | Send message | 1 field |
| /calendar | Calendar | Add event | — |
| /notes | Notes | Create note | 3 fields |
| /settings | Settings | Edit company | — |
| /profile | Profile | Edit profile | — |

---

## 2. AUDIT FINDINGS BY CATEGORY

### 🔴 CRITICAL — Biggest UX Friction Points

#### C1: Task Template Form — 10+ Fields, Zero Steps
**File:** `task-templates-page.tsx` (1,245 lines — the most complex form in the app)

The `TemplateSheet` component renders all sections at once in a single scrollable drawer:
- Section 1: Name, Type, Status (basic info)
- Section 2: Task Creation Fields builder (custom field list — unlimited rows)
- Section 3: Task Completion Fields builder (another custom field list)
- Section 4: Proof of Completion toggles (6 switches)
- Section 5: Default Payment (2 fields)

A user opening "New Task Template" is immediately confronted with a 5-section mega-form. Most sections are irrelevant until the basics are set.
**UX Law violated:** Progressive Disclosure, Miller's Law, Cognitive Load.

**Fix:** Multi-step wizard. Steps: (1) Basic Info → (2) Task Fields → (3) Completion & Proof → (4) Payment → Review.

---

#### C2: Roster Builder — 12+ Fields, Complex Single Sheet
**File:** `roster-builder-page.tsx`

The roster form is a single sheet with: name, code, description, status, location type, location text/geo picker, cycle start date, day shift times (2 fields), night shift times (2 fields), early offset, then a full block pattern builder with drag-drop controls.

A user creating a new roster hits ALL of this at once. Location is irrelevant until the basics are set. Block pattern building requires understanding of D/N/S/O codes with no guidance for new users.
**UX Law violated:** Progressive Disclosure, Hick's Law, Fitts's Law.

**Fix:** 4-step wizard: (1) Name, Code, Status → (2) Shift Times & Cycle Date → (3) Location & Geofence → (4) Block Pattern & Workers → Review.

---

#### C3: Employee Invite Form — 6+ Fields, No Step Structure
**File:** `employees-list-page.tsx`

The invite sheet contains: First Name, Last Name, Email, Phone, Role (dropdown), Password (for new accounts). The designation/department assignment requires a separate action after creation.
**UX Law violated:** Progressive Disclosure, Miller's Law.

**Fix:** 2-step: (1) Name, Email, Phone → (2) Role, Department, Designation → Summary.

---

#### C4: Task Creation — 8+ Fields in Single Sheet
**File:** `today-tasks-page.tsx`

The CreateTaskSheet renders all fields in sequence: Template picker → Title → Description → Priority → Due Date → then conditional scheduling options (recurrence type, days-of-week, day-of-month) → then Assignees → then Payment.

The form layout has no clear grouping and the conditional scheduling section appears/disappears in the middle of the form, creating layout shifts.
**UX Law violated:** Cognitive Load, Progressive Disclosure, Miller's Law.

**Fix:** 3 steps: (1) Template, Title, Type, Priority → (2) Assignees, Due Date, Recurrence → (3) Notes, Payment → Review.

---

### 🟡 IMPORTANT — Friction Points Affecting Daily Use

#### I1: No Inline Status Toggle for Tasks
Currently, to change a task's status, the user must drag the kanban card OR open the full Task Detail Drawer. For quick status changes in table view mode, there's no affordance.
**Fix:** Add inline status dropdown badge on each row in table view — click to toggle without opening the drawer.

#### I2: No Inline Priority Toggle
Priority can only be changed by opening the full Task Detail Drawer.
**Fix:** Priority chip is clickable — opens a small popover with priority options.

#### I3: Department Form Has "Tags" But No Guidance
The `TagChipInput` in the Department form has no placeholder explaining what tags are used for. New users will skip this entirely.
**Fix:** Add a tooltip or description: "Tags help you filter and categorize departments. E.g. 'Remote', 'NSW', 'Night Shift'."

#### I4: Empty State on Tasks Page Shows No CTA
When there are no tasks and the user filters to "today", they see `EmptyState` with no "Create Task" button. The Create button is only in the top PageHeader.
**Fix:** Pass `action={{ label: 'Create First Task', onClick: openCreate }}` to the EmptyState on the tasks board.

#### I5: Confirm Dialog is Generic For All Deletes
The same `ConfirmDialog` pattern ("Are you sure?") is used for both deleting a task instance (low risk) and deleting a roster with active workers (high risk). The weight should differ.
**Fix:** Add risk levels to `ConfirmDialog`. High-risk deletes should require typing the name.

#### I6: Search is Debounced But Not Indicated
The search inputs are debounced (`useDebounce`) but there's no loading indicator while the debounce fires + results load. Users don't know if their search is being processed.
**Fix:** Show a spinner in the search input while loading, and show "X results for 'query'" below the search bar.

#### I7: Global `Cmd+K` Search Does Not Appear to Be Wired
`command-search.tsx` exists in shared components but the trigger (keyboard shortcut) may not be registered globally. Need to verify.
**Fix:** Ensure `useEffect` in the root layout registers `Cmd+K` / `Ctrl+K` globally.

#### I8: FormSheet Footer Has Cancel on Left, Save on Right — Correct
This is correct Fitts's Law positioning. No change needed here.

#### I9: No "Required Field" Markers in Many Forms
The Departments form marks `*` on Name. But the Designations form, Holidays form, and Finance forms have no required-field indicators.
**Fix:** Universal pattern: All required fields get `<span className="text-destructive">*</span>` next to the label.

#### I10: No Draft Auto-Save
If a user half-fills a roster creation form and closes the sheet (accidentally or to check something), all data is lost. The form resets.
**Fix:** Implement `useLocalStorageDraft(key, formState)` hook that auto-saves on every change and restores on open. Applied to the 5 highest-frequency forms.

#### I11: No Skeleton Loader That Matches Content Shape
Most pages use `<Skeleton className="h-12 w-full" />` repeated, but the skeleton doesn't match the table layout the content will actually render in. Users experience jarring layout shift.
**Fix:** Build `<TableSkeleton rows={5} cols={4} />` shared component that renders skeleton cells inside a real `<Table>` structure.

#### I12: Date Fields Don't Default to Today
The task creation form's `Due Date` field has no default — user must manually pick today's date. For most tasks, today or tomorrow is the correct date.
**Fix:** Default Due Date to today's date (`new Date().toISOString().slice(0, 10)`).

#### I13: Payroll, Reports, Balance Sheet, Cash Flow Pages Appear to be Stubs
These pages likely have limited functionality. They need proper empty states explaining what they show and when data will appear, not a blank page.

---

### 🟢 GOOD — Things Already Working Correctly

- ✅ Sonner toast system present and used consistently
- ✅ `ConfirmDialog` exists and used for deletes (just needs risk-level enhancement)
- ✅ `EmptyState` component exists and is used in most list views
- ✅ `FormSheet` is a reusable standard across all forms — great architecture
- ✅ Debounced search is implemented in employee and departments pages
- ✅ TanStack Table with sorting and pagination is used on key pages
- ✅ Skeleton loaders exist and are used on some pages
- ✅ `command-search.tsx` exists for global search
- ✅ Required field `*` markers on some forms
- ✅ `useApiMutation` wraps all saves with loading states and error handling
- ✅ Cancel/Save button order is correct (cancel left, primary right)
- ✅ Escape to close sheets/dialogs works via Radix primitives
- ✅ Dark mode via `theme-provider.tsx`
- ✅ Avatar initials fallback for workers without photos

---

## 3. PRIORITIZED IMPLEMENTATION PLAN

### Priority 1 — MUST DO (Highest user frequency × highest friction)

| # | Item | Pages Affected | Effort |
|---|---|---|---|
| P1.1 | `<StepWizard>` reusable component | All complex forms | M (build once) |
| P1.2 | Task Template Form → 4-step wizard | task-templates-page | M |
| P1.3 | Roster Builder Form → 4-step wizard | roster-builder-page | M |
| P1.4 | Task Creation Form → 3-step wizard | today-tasks-page | M |
| P1.5 | `useLocalStorageDraft` hook | top 5 forms | S |
| P1.6 | Default Due Date = today | today-tasks-page | XS |

### Priority 2 — HIGH VALUE (Daily friction)

| # | Item | Pages Affected | Effort |
|---|---|---|---|
| P2.1 | Employee Invite → 2-step | employees-list-page | S |
| P2.2 | Inline task status popover (table view) | today-tasks-page | S |
| P2.3 | Required field `*` markers universally | all forms | XS |
| P2.4 | `<TableSkeleton>` matching real layout | all table pages | S |
| P2.5 | Tasks empty state has Create CTA | today-tasks-page | XS |
| P2.6 | Global `Cmd+K` shortcut wired in layout | root-layout | XS |

### Priority 3 — POLISH (Quality of life)

| # | Item | Pages Affected | Effort |
|---|---|---|---|
| P3.1 | Risk-level ConfirmDialog (type-to-confirm for high risk) | departments, roster | S |
| P3.2 | Search results count + loading indicator | all list pages | S |
| P3.3 | Tags input tooltip in departments | departments-page | XS |
| P3.4 | Inline priority toggle popover | today-tasks-page | S |
| P3.5 | Stub pages empty state improvement | payroll, reports, balance sheet | XS |

---

## 4. ARCHITECTURE DECISIONS

### 4.1 StepWizard Component Design

```tsx
// Usage:
<StepWizard
  steps={[
    { title: 'Basic Info', validate: () => !!form.name },
    { title: 'Shift Times', validate: () => true },
    { title: 'Block Pattern', validate: () => form.blocks.length > 0 },
    { title: 'Review', validate: () => true },
  ]}
  onComplete={handleSave}
  saving={saving}
  draftKey="roster-draft"       // → useLocalStorageDraft
>
  {(step) => (
    <>
      {step === 0 && <Step1BasicInfo form={form} setForm={setForm} />}
      {step === 1 && <Step2ShiftTimes form={form} setForm={setForm} />}
      {step === 2 && <Step3BlockPattern form={form} setForm={setForm} />}
      {step === 3 && <ReviewPanel form={form} onJumpTo={...} />}
    </>
  )}
</StepWizard>
```

**Props:**
- `steps: { title: string; validate: () => boolean | string }[]`
- `onComplete: () => void`
- `saving: boolean`
- `draftKey?: string` — if provided, uses localStorage draft
- `children: (currentStep: number, goToStep: (n: number) => void) => ReactNode`

**Step Indicator Design:**
- Horizontal pill row with step numbers
- Done steps show ✓ in primary color
- Current step shows filled circle
- Future steps show empty circle with muted color
- On mobile: collapses to "Step 2 of 4 — Shift Times"

### 4.2 useLocalStorageDraft Hook

```ts
function useLocalStorageDraft<T>(key: string, initial: T): [T, (v: T) => void, () => void] 
// Returns [value, setValue, clearDraft]
// Auto-saves to localStorage on every setValue
// On first mount: checks localStorage, returns saved value if found
// clearDraft: called on successful save to wipe localStorage
```

### 4.3 TableSkeleton Component

```tsx
<TableSkeleton rows={5} columns={['200px', '120px', '100px', '80px', '120px']} />
// Renders a real <Table> structure with Skeleton cells matching column widths
// Prevents layout shift on data load
```

### 4.4 Required Field Standard

All required fields: wrap label text with `<RequiredLabel>Field Name</RequiredLabel>` — a tiny utility that renders the `*` consistently.

---

## 5. WHAT IS NOT CHANGING (Deliberately)

- FormSheet remains as the container for all wizard steps (the wizard lives inside a FormSheet)
- API contracts untouched — all changes are client-side only
- TanStack Table usage stays — pagination/sort/filter logic is good
- Sonner toast system stays — works well
- The `ConfirmDialog` component stays — just gets optional risk level
- Routing structure stays unchanged

---

## 6. IMPLEMENTATION ORDER

The actual coding work will be done in this sequence:

1. **Build `StepWizard` component** → `src/components/shared/step-wizard.tsx`
2. **Build `useLocalStorageDraft` hook** → `src/hooks/use-local-storage-draft.ts`
3. **Build `TableSkeleton` component** → `src/components/shared/table-skeleton.tsx`
4. **Task Template → wizard** (highest friction, admin daily use)
5. **Roster Builder → wizard** (complex, used by admins regularly)
6. **Task Creation → wizard** (used every day by supervisors/admins)
7. **Employee Invite → wizard**
8. **Universal `*` required field markers**
9. **Inline task status popover**
10. **`Cmd+K` global shortcut**
11. **TableSkeleton rollout**
12. **Draft auto-save rollout**
13. **Risk-level ConfirmDialog**
14. **Polish: search count, tag tooltips, default dates**
