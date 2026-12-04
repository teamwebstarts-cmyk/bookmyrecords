# BookMyRecords Portal — UI/UX Documentation (v1)

Derived from the live site `bookmyrecords.vercel.app` (`bmr-ds.css`, `bmr-hero.css`) and the flow in `01-USER-FLOW.md`.

## 1. Design principles
1. **Trust first** — financial/legal domain: calm blues, lots of whitespace, no loud effects.
2. **One job per screen** — admin: "what needs me?"; client: "what do I need to do?".
3. **Status is always visible** — coloured chips with the same meaning everywhere.
4. **Consistent CRUD** — list → search/filter → row action → modal/side form → toast.
5. **Modern + AI feel** — soft gradients, glass cards, subtle glow, an "AI Brief" card on the admin dashboard, sparkle icon for smart suggestions.
6. **Accessible** — AA contrast, visible focus rings, 44px touch targets on client side, keyboard-closable modals.

## 2. Brand tokens (taken from the website)
| Token | Value | Use |
|---|---|---|
| `--brand` | `#0b5ed7` | primary buttons, links, active nav |
| `--brand-dark` | `#0846a8` | hover |
| `--navy` | `#071d4b` | sidebar, hero panels |
| `--gold` | `#ffc107` | accent, highlights, badges, CTA on dark |
| `--surface` | `#f2f6fb` | app background |
| `--ink` | `#1f2a44` | text |
| `--muted` | `#4a5568` / `#64748b` | secondary text |
| `--line` | `#d9e2ec` | borders |
| success / warning / error | `#22c55e` / `#f59e0b` / `#e53935` | status |
| cyan / green (hero) | `#20c5ec` / `#13c89a` | AI gradient accents |

Typography: **Marcellus** (serif) for page titles & big numbers — same as website headings; **Montserrat** for UI text.
Scale: 12 / 13 / 14 (base) / 16 / 20 / 28 / 36. Radius: 12px cards, 10px inputs, full for chips. Shadow: `0 1px 2px rgba(7,29,75,.06), 0 8px 24px -12px rgba(7,29,75,.18)`.

## 3. Layout
```
┌ Sidebar (navy, 256px) ┬──────────── Topbar (search · role chip · avatar/logout) ─┐
│ logo BMR              │  Page header: Title (Marcellus) + subtitle + actions      │
│ nav items (icons)     │  Content: cards / tables / tabs  (max-w 1280, p-6)        │
│ footer: user + reset  │                                                           │
└───────────────────────┴───────────────────────────────────────────────────────────┘
Mobile: sidebar → slide-over drawer, tables → horizontally scrollable, forms single-column.
```
- **Admin:** dense, table-heavy, navy sidebar with gold active indicator.
- **Client:** lighter, friendlier — same shell but card-first, larger type, action-required strip, no tables on home.
- **Partner:** minimal, only 1 nav item (Tasks).

## 4. Component library
| Component | Variants / notes |
|---|---|
| Button | primary (blue), gold (on dark), secondary (white/border), ghost, danger; sm/md; loading/disabled |
| Badge/Chip | neutral, info, success, warning, danger, gold, purple |
| Card | white, border, shadow; `CardHeader` with title + action |
| StatCard | icon bubble, Marcellus number, delta/hint, clickable |
| Table | sticky header look, zebra hover, row actions, empty state |
| Modal | centered, sizes sm/md/lg/xl, esc to close, footer actions |
| Confirm | destructive confirmation with consequence text |
| Tabs | underline tabs with counts |
| Field | label, required star, help, error, Input/Select/Textarea/Checkbox/Date |
| FileField | dashed drop zone, chosen file row, status chip, replace/remove |
| Stepper | horizontal (form) and vertical (service progress) |
| ProgressBar | brand gradient |
| Toast | bottom-right, success/error, auto-dismiss |
| EmptyState | icon, message, CTA |
| ChatThread | bubbles (client right/blue, team left/white), composer |
| Avatar | initials on gradient |

## 5. Status vocabulary (same everywhere)
| Engagement (admin) | Client label | Chip colour |
|---|---|---|
| Documents pending | Action required | warning (amber) |
| Documents in review | Under review | info (blue) |
| In progress | Started | brand/purple |
| On hold | On hold | neutral |
| Completed | Completed | success |

Document: Pending review (amber) · Approved (green) · Rejected (red) · Not uploaded (grey).
Compliance: Upcoming (blue) · Docs requested (amber) · In progress (purple) · Filed (green) · Overdue (red).
Payment: Paid (green) · Pending (amber).
Task: Assigned (blue) · In progress (purple) · Done (green).

## 6. Screen specs

### Login
Split screen: left navy panel with gold headline *"Your business records, one secure place."* + 3 trust bullets (DPDP-compliant, expert CA/CS team, live status tracking); right white card: email → code. Below: "Demo access" chips (Admin / Client / Partner) for the prototype. Not-registered state shows advisor phone + WhatsApp CTA. No signup link.

### Admin Dashboard
Row 1: 6 StatCards (clickable). Row 2 (2/3 + 1/3): **Needs attention** list • **AI Brief** card (navy→blue gradient, sparkle, 3 bullet insights, `Run reminder sweep`). Row 3: Upcoming compliance table • Recent activity timeline. Quick action bar at top right.

### Clients
Header `Clients` + `+ Add client`. Filter bar (search, status, business type). Table: Avatar+name/company, contact, services (count chips), balance, status, actions (kebab: view/edit/pause/delete). Add/Edit modal (2-column form). Client profile = hero card + tabs (Overview · Services · Documents · Compliance · Payments · Notes).

### Assign service (wizard modal, 4 steps)
Client → Service (cards with doc count) → Commercials → Partner & confirm. Right side live summary ("Will create: 1 engagement, 2 payments, 4 filings, 1 task").

### Engagement detail (admin)
Left (2/3): stepper card, documents/form card (table with inline approve/reject), timeline. Right (1/3): status card with select, money card, partner card, notes, danger zone.

### Services
Cards grid grouped by category; each card: icon, name, type chip, doc count, steps count, active toggle, Edit/Duplicate/Delete. Editor = 4 tabs with sticky save bar. Form builder: left sections/fields list with up/down/delete & inline edit, right live preview.

### Documents queue / Compliance / Payments
Table-first, filter pills on top, summary tiles on Payments and Compliance, tabs for Reminder log.

### Team
Partners cards (role, permissions as chips, open tasks) + tasks table; Add/Edit partner modal with access toggles.

### Messages
Two-pane inbox; unread dot; composer with Enter-to-send.

### Client Home
Hero strip (navy gradient): "Hello, {name}" + advisor card (call/WhatsApp/chat). Action-required amber banner. Service cards grid (progress ring/bar, doc count, CTA). Upcoming filings list with countdown chips. Reminder feed.

### Client Service Page
Top: back + title + status. 2-column: left **multi-step form** (stepper on top, one section per step, save & continue, review & submit); right: progress timeline, payment summary, help card (chat/call).

### Partner
Task list with tabs; Task page: summary, instructions, documents (permission-gated), output upload, Start / Mark done.

## 7. Interaction rules
- Every create/edit happens in a **modal**; deletes always ask for **confirmation** with impact.
- Success → toast; destructive → confirm; validation inline under the field (red text) + blocks submit.
- Uploads are simulated (file name + size recorded) in the prototype.
- Loading states: skeleton while local store hydrates; empty states everywhere with next-step CTA.
- Deep links: dashboard tiles/rows go to filtered lists/detail pages.

## 8. Microcopy
Friendly, plain English (website mixes Hindi/English; client microcopy kept simple): "Action required", "We're reviewing your documents", "Your advisor will add services shortly."

## 9. Implementation map
`src/lib` (types, seed, store, utils) · `src/components` (ui, Shell, shared, FormRenderer) · `src/app/admin/*` · `src/app/client/*` · `src/app/partner/*` · `src/app/page.tsx` (login).
Data: mock seed (dates relative to today), persisted in `localStorage`, reset from login/sidebar.
