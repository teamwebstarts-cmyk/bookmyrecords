# BookMyRecords Portal — User Flow (v1)

> Scope: **Admin Portal**, **Client Portal**, and a small **Partner Portal** (CA/CS/Accountant, limited access).
> Not in scope: public landing page (already built), self-signup, public pricing, online checkout, AI diagnostic engine, mobile app.
> Nothing here is "extra" — every item comes from the conversation with Aarti or from the BookMyRecords website.

---

## 0. The business model in one paragraph

BookMyRecords sells **services** (company registration, GST, MSME, accounting, ITR, trademark, loans, health checkup…).
The sale is closed by a **human** (phone/WhatsApp) — prices are **never public**; a payment link is sent manually.
**After payment**, the admin creates the client in the portal and **assigns the purchased services**. From that moment the client
gets a login, sees one **card per service**, fills a **multi-step document form**, can **chat** with the team, and tracks **status**.
Recurring services (GST, accounting, ITR) also generate **compliance deadlines** with **automatic reminders** (7 days before).
The admin can **assign a partner** (CA/CS/accountant) to a job; the partner only sees what is assigned to them.

**Golden rule:** *Only people who bought a service can enter the client portal.* No public registration.

---

## 1. Roles and access matrix

| Capability | Admin | Client | Partner |
|---|:-:|:-:|:-:|
| Create/edit/delete clients | ✅ | ❌ | ❌ |
| Create/edit services & form builder | ✅ | ❌ | ❌ |
| Assign service to client (+ amount) | ✅ | ❌ | ❌ |
| See prices / payments | ✅ all | ✅ only own services | ❌ |
| Fill form & upload documents | ✅ (on behalf) | ✅ own | ❌ |
| Approve / reject documents | ✅ | ❌ | ❌ |
| Change service status / stage | ✅ | ❌ (read-only) | ❌ (only own task status) |
| Compliance calendar & reminders | ✅ manage | ✅ view own | ✅ view assigned |
| Chat | ✅ all clients | ✅ own thread | ❌ |
| Manage partners & scope | ✅ | ❌ | ❌ |
| Upload output / mark task done | ✅ | ❌ | ✅ assigned only |
| See client phone/email | ✅ | own | only if admin grants "see contact" |

---

## 2. Login flow (all roles, one screen)

```
Open portal ─► Enter registered email ─► [Send code]
      │                                      │
      │                          email found?│
      │                        ┌─────no──────┴──────yes────┐
      │                        ▼                           ▼
      │      "This portal is only for BookMyRecords   Enter 6-digit code (demo: 123456)
      │       clients. Talk to your advisor."                │
      │       (+ call / WhatsApp link)                       ▼
      │                                             role = admin   ─► /admin
      │                                             role = client  ─► /client
      │                                             role = partner ─► /partner
```

Rules
- **No sign-up button.** Admin pre-registers an email; the client simply logs in with the **same email** (OTP/password-less, as discussed).
- Phone verification (OTP) is recommended in production (Register Karo missed it). In the prototype the code is `123456`.
- A client with `Portal access = off` sees "Your access is paused, contact your advisor".
- Logout always returns to the login screen.

---

## 3. ADMIN flow

### 3.1 Sidebar (IA)

1. **Dashboard**
2. **Clients** (CRM)
3. **Services** (catalog + form builder)
4. **Engagements** (every client↔service assignment)
5. **Documents** (review queue)
6. **Compliance** (calendar, reminders)
7. **Payments**
8. **Team** (partners + tasks)
9. **Messages** (chat inbox)

### 3.2 Dashboard — "what needs me today?"

Shows (all clickable → deep link):
- KPI tiles: Active clients · Active services · Docs awaiting review · Filings due in 7 days · Overdue filings · Outstanding payments.
- **Needs attention** list: docs to review, overdue filings, unpaid balances, unread chat.
- **Upcoming compliance** (next 7 days) with `Send reminder` quick action.
- **AI-style daily summary** (rule-based text): "3 filings are due this week, 2 documents are waiting for review…".
- Recent activity feed.
- Quick actions: `+ Add client`, `+ Assign service`, `+ New service`, `Send due reminders`.

### 3.3 Client CRUD — the main CRM flow

```
Clients list ─► [+ Add client] ─► modal form
   fields: Full name*, Email* (= login id), Phone*, Company, Business type*, City, GSTIN/PAN (optional), Notes, Portal access (on)
   [Save] ─► client created ─► toast "Client added" ─► opens Client profile ─► banner "Assign first service →"
```

Client list: search (name/company/email/phone), filter (status, business type), sort, row click → profile.
Row actions: View · Edit · Pause/Resume portal access · Delete (confirm; also deletes their engagements → warns with counts).

**Client profile** (tabs):
| Tab | Content |
|---|---|
| Overview | Contact card, services count, total billed / paid / balance, next due date, quick `Assign service`, `Message` |
| Services | Cards of all engagements (status chip, progress, amount) → click opens Engagement detail |
| Documents | All documents across services with status |
| Compliance | Filings of this client |
| Payments | Payment records of this client |
| Notes | Internal notes (never visible to client) |

### 3.4 Assign service to a client (the heart of the system)

Entry points: Client profile → `Assign service` · Dashboard quick action · Engagements → `+ New engagement`.

```
Step 1  Select client (pre-filled if coming from profile)
Step 2  Select service from catalog (shows category, one-time/recurring, doc count)
Step 3  Commercials:  Agreed amount (₹)*, Amount received now (₹, optional), Payment method, Start date
Step 4  Assign partner (optional) + instructions
Step 5  Confirm  ─►  system does:
          • creates Engagement (status = "Documents pending" if service has file fields, else "In progress")
          • creates Payment record(s): received (paid) + balance (pending, with payment link)
          • if service is recurring ⇒ generates Compliance items (periods + due dates)
          • if partner chosen ⇒ creates Task for partner
          • logs activity, sends "Welcome / documents required" email (mock toast)
```
A client may hold **multiple services**; the same service may be assigned again for another period/entity.

### 3.5 Engagement detail (admin) — one page per client-service

Header: Client · Service · Status chip · Amount / Paid / Balance · Partner · Start & target date.

Sections:
1. **Progress stepper** — steps come from the service's *Process* (e.g. Docs collected → Name approval → Filing → Certificate). `Move to next step` / `Set step`. Final step ⇒ **Completed**.
2. **Status control** — Documents pending · Documents in review · In progress · On hold · Completed (client sees friendly version: *Pending / Started / Completed*).
3. **Documents & form data** — one row per field defined in the service form:
   - text/date/number: shows value (admin can edit through "Fill on behalf").
   - file: shows file name, uploader (client/admin), status. Actions: `Upload on behalf`, `Approve`, `Reject (with reason)`, `Remove`.
   - **Auto rules:** all required documents approved ⇒ status moves to *In progress*; any rejection ⇒ back to *Documents pending* and client sees "Action required".
4. **Payments** — list, `Add payment`, `Mark as paid`, `Copy payment link`, delete.
5. **Partner & tasks** — assign/reassign partner, create task with instruction & due date.
6. **Timeline** — immutable log of everything (assigned, uploaded, approved, status changed…).
7. **Internal note**.
- Danger zone: Delete engagement (confirm).

### 3.6 Service catalog CRUD + Form builder

```
Services list (cards/table) ─► [+ New service] or [Edit]
 Service editor tabs:
   1. Details      : Name*, Category*, Type (one-time | recurring), Description, Standard price (internal), Turnaround days, Active
   2. Process      : ordered steps (add / rename / reorder / delete) → becomes the client stepper
   3. Form builder : sections (steps of the client form) → fields
        field = label, type (text · long text · number · date · dropdown · checkbox · FILE upload), required?, help text, options (dropdown)
        actions: add/edit/delete/reorder field, add/rename/delete section, "Insert template" (KYC, Business details, Bank & financial docs)
        live preview of the client form
   4. Compliance   : (only if recurring) frequency (monthly/quarterly/annual), due day, reminder lead days (7,3,1)
 [Save] ─► catalog updated ─► used for NEW assignments immediately
```
Rules
- Editing a service **does not rewrite** forms of already-running engagements that have submitted data (we snapshot labels by field id; new fields appear as extra optional items).
- A service with running engagements **cannot be deleted** — it can be **deactivated** (hidden from "Assign").
- "Duplicate" creates a copy for fast variants.

### 3.7 Documents (review queue)

Table of every file with status *Pending review* (default filter), columns: Client · Service · Document · Uploaded by · Date.
Row: `Preview` (mock), `Approve`, `Reject` (reason required). Bulk-approve selected. Filters: status, client, service.

### 3.8 Compliance & reminders

- Views: **List** (due date ascending) with filters (Due this week · Overdue · Upcoming · Filed) and a month-grouped view.
- Row: Client · Service · Period (e.g. *Nov 2025*) · Due date · Status · Partner.
- Row actions: `Request documents` (status → *Docs requested*, in-app + email reminder), `Assign partner`, `Mark filed` (acknowledgement no.), `Send reminder`.
- Status: Upcoming → Docs requested → In progress → Filed. **Overdue** is computed (due date passed & not filed).
- `Run reminder sweep` (also automatic daily in production): for each unfiled item and each lead day in service rules (7/3/1/0) that has been reached and not yet sent ⇒ create reminder (Email + WhatsApp + in-app). Overdue ⇒ one "overdue / penalty risk" reminder.
- **Reminder log** tab: who/when/channel/message.
- Only for clients who actually bought the compliance service (items exist only through assignment).

### 3.9 Payments

Ledger of all payments: Client · Service · Amount · Method · Status (Paid/Pending) · Date · Reference.
Actions: `Add payment`, `Mark paid` (reference no.), `Copy payment link`, delete. Tiles: Billed · Collected · Outstanding.
Payments are **recorded by admin** (sale closed offline). Client only sees their own and may use "Pay balance" (gateway simulated).

### 3.10 Team (partners) & access

```
Team ─► [+ Add partner] ─► name*, email* (login), phone, role (CA · CS · Accountant · Consultant)
        Access toggles:  ☑ can upload output   ☑ can view client documents   ☐ can view client contact
Partner row: Edit · Deactivate · Delete (blocked if open tasks)
Tasks table: Partner · Client · Service · Instruction · Due · Status · Output
```
Scope is **task-bound**: a partner sees only clients/engagements for which a task is assigned.

### 3.11 Messages

Left: client threads (last message, unread dot). Right: thread + composer. Admin can send as "BookMyRecords Team". Threads are per client (not per service) with an optional tag of the related service.

---

## 4. CLIENT flow

### 4.1 After first login (home)

```
/client
 ├─ Greeting + advisor contact (call / WhatsApp / chat)
 ├─ ACTION REQUIRED strip: "2 documents needed for GST Registration" / "1 document rejected" → opens that service
 ├─ MY SERVICES: one card per assigned service
 │     card = icon, name, status chip (Pending / Started / Completed), progress bar, "X of Y documents", CTA [Continue form] / [View details]
 ├─ UPCOMING FILINGS (only if compliance service) with due date & countdown
 └─ LATEST REMINDERS / updates
```
No pricing page, no "buy" button, no catalogue (portal is only for customers). Empty state (if no services yet): "Your advisor will add your services shortly."

### 4.2 Service detail (client)

```
Card click ─► Service page
 Header: service name, status chip, expected completion
 1. Progress stepper (read-only, from service Process)
 2. Documents & details — MULTI-STEP FORM
       Step per section (e.g. Applicant details → Identity proof → Address proof → Review)
       - text/date/number/dropdown/checkbox inputs
       - file upload fields with status chips (Pending review / Approved / Rejected + reason)
       - [Save & continue] saves draft; can leave and come back
       - Final "Review & Submit": lists missing required items; submit blocked until all required are filled/uploaded
       - After submit: status "Documents in review"; fields lock except rejected documents (re-upload allowed)
 3. Payments: Total, Paid, Balance, receipts; [Pay balance] if pending
 4. Timeline of updates
 5. Chat shortcut (tags this service)
```
Client cannot: change status, delete submitted docs that are approved, see other clients, see internal notes.

### 4.3 Other client pages
- **Compliance**: upcoming and past filings, due date, status, "Upload documents for this month" (links to its service), reminders received.
- **Documents**: vault listing all files by service with status.
- **Messages**: chat with team; call button.
- **Profile (header menu)**: view contact details, logout (edit requests go via chat — keeps CRM data clean).

### 4.4 Client-side reminder behaviour
7 days / 3 days / 1 day / due day before a filing date → in-app notice + email + WhatsApp (mock log). "Documents requested" appears as ACTION REQUIRED.

---

## 5. PARTNER flow (limited)

```
Login ─► /partner ─► "My tasks" (Assigned · In progress · Done)
Task row ─► Task detail:
    • Client & service summary (contact hidden unless allowed)
    • Instruction from admin, due date
    • Client documents (approved ones only, if permission) — preview/download (mock)
    • Upload output (e.g. GST acknowledgement, certificate, ITR-V)
    • [Start] → status In progress ;  [Mark done] (requires ≥1 output if upload permission)
After done ─► admin gets activity + engagement timeline entry; linked compliance item → Filed
```
Partner **cannot** see prices, other clients, other partners, or chat.

---

## 6. End-to-end journey (the story to test)

1. Sales team closes a sale by phone; payment link sent by WhatsApp; client pays.
2. Admin → Clients → `+ Add client` (name, email, phone…).
3. Admin → `Assign service` (Company Registration ₹16,000 received, GST ₹3,000 balance pending, MSME ₹1,500…).
4. Client logs in with the same email → sees 3 cards, "Action required".
5. Client completes multi-step form + uploads → submits → status *Documents in review*.
6. Admin → Documents queue → approves (or rejects one with reason → client notified, re-uploads).
7. All required approved → status auto *In progress*; admin assigns CA partner with instructions.
8. Partner logs in, downloads docs, does the work, uploads output, marks done.
9. Admin moves step → *Completed*; client sees *Completed* + output documents.
10. Recurring GST: deadlines auto-generated → reminders 7/3/1 days before → client uploads sales/purchase data → partner files → admin/partner mark *Filed*.

---

## 7. Edge cases & business rules

| Case | Behaviour |
|---|---|
| Duplicate client email | Blocked: "A client/partner/admin already uses this email" |
| Client deleted | Confirm dialog lists number of services/payments that will be removed |
| Service edited after assignment | Existing submitted data untouched; new fields optional for old engagements |
| Document rejected | Reason mandatory; engagement back to *Documents pending*; client sees red banner |
| Payment balance pending | Client sees balance + link; admin sees outstanding on dashboard |
| Recurring service completed/cancelled | Future compliance items stop being generated (admin can delete remaining) |
| Access paused | Client cannot log in; data kept |
| Partner deactivated | Cannot log in; tasks remain visible to admin for reassignment |
| Overdue filing | Red chip, shows on dashboard "Needs attention", one-time overdue reminder |
| Price visibility | Never on public site; shown to a client only inside their own service after purchase |

---

## 8. Deliberately NOT built (avoid over-engineering)

Public signup · online cart/checkout · coupon engine · invoicing/GST invoice PDFs · real WhatsApp/email gateways (stubbed as logs) · real video/voice calls (call link only) · AI engine for the free checkup (lives on website) · role-builder with custom permissions (3 fixed roles + 3 partner toggles) · multi-tenant/white-label.

---

## 9. Data entities (for later DB phase)

`User(admin)` · `Client` · `Partner` · `Service` (+ `Process steps`, `Form fields`, `Compliance rule`) · `Engagement` (+ `FormData`, `Files`, `Timeline`) · `Payment` · `ComplianceItem` · `Reminder` · `Task` · `Message` · `Activity`.
Relations: Client 1—N Engagement N—1 Service; Engagement 1—N Payment; Engagement 1—N ComplianceItem (recurring); Partner 1—N Task N—1 Engagement; Client 1—N Message.

Prototype status: UI runs on **mock data persisted in localStorage**, fully clickable & CRUD-capable across all three portals (same data store → cross-portal linking is real).
