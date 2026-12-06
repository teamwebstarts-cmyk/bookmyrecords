# Project Guide

Book My Records marketing site (static multi-page HTML) plus the Node API (`api/`, `server.js`),
the Next.js partner/admin portal (`dashboard/`) and the automated test suites (`tests/`).
This guide is for contributors navigating the tree, running the site locally, and checking that nothing broke.

## Repository layout

```text
.
├── *.html                  # Public site pages — MUST stay at root (see "Why pages live at the root")
├── assets/                 # Shared CSS, JS, fonts, images, video for every page
├── api/                    # Node API handlers
│   ├── checkup/            # AI report, scoring, PDF, storage, booking, notifications
│   └── chat/               # Public website chatbot (RAG retrieval, session memory)
├── server.js               # Static file server + API router + dashboard proxy
├── tests/                  # Verification suites (see "Verification")
├── scripts/                # One-off maintenance/build scripts (not served)
├── dashboard/              # Next.js admin/partner/client portal
├── docs/
│   ├── bookmyrecords/      # Living product & architecture specs
│   └── reports/            # Point-in-time milestone reports, handover, SRS
├── dev/                    # Internal-only utilities (never deployed)
├── storage/                # Runtime data (gitignored contents)
└── .github/workflows/      # CI
```

### Why pages and `assets/` live at the repo root

This is deliberate, not sloppiness — moving them breaks the site:

1. **Every page references `assets/...` relatively** (694 references). Moving an HTML file into a
   subfolder would break all of them at once.
2. **Vercel `cleanUrls`** serves `/about` from `about.html` at the static root; pages must be at root.
3. **`server.js`** resolves pages and assets against `PUBLIC_DIR = __dirname`.
4. **`verify_m2`, `verify_e2e`, `verify_m4`** read HTML from the repo root, and `api/chat/rag.js`
   indexes pages by root-relative path.

Keep new public pages at the root with `assets/...` links. Anything that is not a public page
belongs in `tests/`, `scripts/`, `docs/`, `dev/` or `dashboard/`.

## Quick start

```powershell
python -m http.server 8765
```

Open pages from the repo root, for example:

| URL | File | Role |
|-----|------|------|
| `/` or `/index.html` | `index.html` | Home 06 (main entry) |
| `/about.html` | `about.html` | About |
| `/contact.html` | `contact.html` | Contact |
| `/faq.html` | `faq.html` | FAQ (accordion) |
| `/pricing.html` | `pricing.html` | Pricing |
| `/services1.html` | `services1.html` | Service grid (style 01) |
| `/service2.html` | `service2.html` | Service grid (style 02) |
| `/service-details.html` | `service-details.html` | Service details |
| `/terms-conditions.html` | `terms-conditions.html` | Terms & conditions |

One dependency is required for server-side PDF generation: `npm install` (only `pdf-lib`). No build step.

## Portal deployment (Vercel + Render)

The marketing pages are static, but `/admin`, `/client`, `/partner` and `/portal` are served by the
Next.js app in `dashboard/`. That app has its own Vercel project, because a Next.js production build
does not reliably fit in a small Render instance.

| Host | What happens |
|------|--------------|
| **Vercel** (`bookmyrecords`, `bookmyrecords-ehei`) | Static site only. `vercel.json` rewrites `/api/*` to Render and `/admin`, `/client`, `/partner`, `/portal`, `/_next/*` to the dashboard project. |
| **Vercel** (`dashboard`) | The Next.js portal itself. Deploy it from the `dashboard/` directory; `next.config.ts` proxies `/api/admin/*` and `/api/checkup/*` back to Render. |
| **Render** (`bookmyrecords-api`) | The JSON API, stored reports and PDFs. Runs `server.js` via `npm start`. |

The current dashboard URL is `https://dashboard-indol-eta-23.vercel.app`. If it changes, update the
five `vercel.json` rewrites in the static site.

`server.js` can still serve the portal from the same process (that is what the `postinstall` build in
`scripts/build-dashboard.js` is for), so a single-host deployment keeps working where memory allows.
`render.yaml` describes that combined setup.

Local development:

```powershell
node server.js                              # static site + API on :8765
cd dashboard; npm run dev                   # portal on :3000
```

`DASHBOARD_AUTOSTART=0` stops `server.js` from starting the portal (use it when running the portal
separately). `DASHBOARD_ORIGIN=https://…` makes the portal routes redirect instead of proxy.
`ADMIN_PASSWORD` / `ADMIN_TOKEN` protect `/api/admin/*`; the old single-page panel now lives at
`/legacy-admin`.

## Shared stack

Every page uses the same vendor + custom bundle:

- **CSS:** Bootstrap, Swiper, Slick, Boxicons, Bootstrap Icons, `animate.min.css`, `style.css` (home also loads `aos.css`).
- **JS:** jQuery 3.6, Popper, Bootstrap, Swiper, Slick, Waypoints, CounterUp, Isotope, Fancybox, GSAP (+ ScrollTrigger), parallax/smooth-scroll helpers, marquee, `main.js`.
- **Paths:** Always `assets/...` relative to the repo root.

`style.css` and `main.js` are identical across all shipped pages (SHA-256 verified during merge). Clone folders duplicated the same files; only **35** extra images/scripts/videos were merged into root `assets/`.

## Page-specific assets (merged into `assets/`)

| Area | Notable files |
|------|----------------|
| **Home** (`index.html`) | `video/video-bg3.mp4`, `home6/*`, hero/blog/client assets |
| **About** | `inner-pages/braadcrumb-bg2.jpg`, `about-mission-section-img.jpg`, `home2/about-img.jpg`, testimonial/people images, `video/video-bg2.mp4`, `js/chart-custom.js` |
| **FAQ / Contact / Pricing / Terms** | `white-logo.svg`, `inner-pages/braadcrumb-bg5.jpg`; FAQ adds `faq-img.jpg` |
| **Services1** | `braadcrumb-bg1.jpg`, `home2/services-01.jpg`–`06.jpg`, `shape-01.png`, `cover-left-vec.png` |
| **Service2** | `braadcrumb-bg1.jpg`, `home4/services-img-01.jpg`–`06.jpg`, `right-arrow.png`, `people-01.png`–`06.png` |
| **Service details** | `braadcrumb-bg6.jpg`, `service-details-solution-img.jpg`, `service-details-advantage-img.jpg` |

Breadcrumb JPEGs use the template spelling `braadcrumb` in filenames.

## Local patches (all pages)

- Cloudflare obfuscated emails replaced with plain `mailto:` addresses (`infoaploxn@gmail.com`, `info@gmail.com`, and contact-only variants where used).
- Cloudflare `email-decode.min.js` removed from HTML.

## AI / PDF / booking flow

The checkup backend is provider-agnostic. Copy `.env.example` to `.env` and set:

```
AI_BASE_URL, AI_MODEL, AI_API_KEY, AI_MOCK_MODE   # OpenAI-compatible provider
CAL_EVENT_SLUG, CAL_WEBHOOK_SECRET                 # Cal.com booking
STORAGE_ENABLED, STORAGE_DRIVER, SUPABASE_*       # local filesystem or Supabase
RESEND_API_KEY, OWNER_EMAIL, TELEGRAM_*            # owner notification
```

Local run: `node server.js` loads `.env` directly. New endpoints:

| Route | Purpose |
|---|---|
| `POST /api/checkup/submit` | store report + generate PDF + alert owner (idempotent on `report_id`) |
| `POST /api/checkup/booking` | client-side booking fallback |
| `POST /api/checkup/booking-webhook` | Cal.com `BOOKING_CREATED` webhook |
| `GET /api/checkup/report/:id/status` | safe status + PDF link (used by browser poller) |
| `GET /api/checkup/report/:id/pdf` | stored PDF download |
| `GET /api/checkup/report/:id` | full stored record, requires `x-admin-token` header (`ADMIN_TOKEN`) |

See `docs/reports/AI_DEEPSEEK_PDF_STORAGE_BOOKING_PLAN.md` for the full architecture and decisions.

## Verification

```powershell
python scripts/audit-assets.py
npm test              # all regression, E2E, AI-flow and chatbot suites
npm run test:live     # adds a real provider call
npm run smoke         # spawn server, exercise the full HTTP flow
```

Audits every `*.html` at the repo root (`src`, `href`, and inline `url(assets/...)`). Exit code `0` means no missing files.

Test suites (all run by `npm test`, all located in `tests/`):

| Suite | Covers |
|---|---|
| `tests/verify_m2.js` | Links, scripts, titles, required pages and docs deliverables |
| `tests/verify_m3.js` | Deterministic scoring engine, PII scrubbing, health and analyze handlers |
| `tests/verify_m4.js` | Checkup page structure, client validation, backend criteria |
| `tests/verify_e2e.js` | 4-tier end-to-end coverage, responsive and print checks |
| `tests/verify_ai_flow.js` | AI client config, PDF generation, storage, submit and booking |
| `tests/test-chatbot.js` | Chunking, Hindi normalization, PII redaction, session memory |
| `tests/index-chatbot.js` | Chatbot retrieval evaluation over sample questions |

`tests/verify_ai_flow.js` needs a provider key in `.env` to pass; CI supplies a placeholder key.

**Behavioral smoke checks (manual or browser):**

- Home: Swiper sliders, marquee, counters, magic cursor (desktop), `video-bg3.mp4`.
- About: testimonial swiper, CounterUp, Chart.js via `chart-custom.js`, `video-bg2.mp4`.
- FAQ: seven Bootstrap accordions.
- Contact: map iframe (external), form markup (no local submit backend).
- Service details: solution/advantage imagery, testimonial swiper.
- Services1: six service cards and people row.
- Service2: home4 service cards with hover arrows, six consultants.

## Where to edit

| Goal | Location |
|------|----------|
| Page markup | Matching `*.html` at repo root |
| Global styles | `assets/css/style.css` (append; don’t edit vendor CSS) |
| Shared behavior | `assets/js/main.js` |
| New images/video | Under `assets/img/` or `assets/video/` |
| Brand/content for BMR | `docs/bookmyrecords/` (specs) and `assets/img/` (art) |
| Visual conventions | `.cursor/skills/website-design-system/SKILL.md` |
| API handlers | `api/checkup/` and `api/chat/` |
| Admin/partner portal | `dashboard/` (Next.js, run separately) |
| Internal dev utilities | `dev/` (not deployed) |

## Scope & nav

Megamenu still links to other demo routes (`index2.html`, `blog-grid.html`, …) that are **not** in this repo. Shipped pages cross-link among the table above.

Forms and newsletter blocks keep demo markup; they need a backend to submit.

## `scripts/` and `dev/`

- `scripts/` holds one-off maintenance tools: asset audit, clean-URL rewriting, the `how-we-work.html`
  builder, the handover PDF generator and the `service2.html` preparation script. None run at runtime.
- `dev/_preview-icons.html` is an internal icon preview page. It uses root-absolute `/assets/...` links and
  is excluded from deploy via `.vercelignore`.
