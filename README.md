# Project Guide

Book My Records marketing site (static multi-page HTML) plus the Node API (`api/`, `server.js`),
the Next.js partner/admin portal (`dashboard/`) and the automated test suites (`tests/`).
This guide is for contributors navigating the tree, running the site locally, and checking that nothing broke.

## Repository layout

```text
.
├── index.html              # Home page — served from "/"
├── pages/                  # Every other public page (about, services, legal, …)
├── assets/                 # Shared CSS, JS, fonts, images, video
│   ├── css/  js/  img/  fonts/  video/
├── api/                    # Node API handlers
│   ├── checkup/            # AI report, scoring, PDF, storage, booking, notifications
│   └── chat/               # Public website chatbot (RAG retrieval, session memory)
├── server.js               # Static file server + API router + portal proxy
├── dashboard/              # Next.js admin/partner/client portal (own deployment)
├── tests/                  # Verification suites (see "Verification")
│   └── helpers/            # Shared path resolution for the suites
├── scripts/                # Maintenance, build and structure checks (not served)
├── docs/
│   ├── bookmyrecords/      # Living product & architecture specs
│   └── reports/            # Point-in-time milestone reports, handover, SRS
├── dev/                    # Internal-only utilities (never deployed)
├── storage/                # Runtime data (gitignored contents)
├── GATES.md                # Acceptance ledger for the layout refactor
└── .github/workflows/      # CI
```

### How URLs map to files

Public pages use clean URLs, and every page links to assets with a site-absolute path
(`/assets/...`), so pages can move between folders without rewriting links.

| Request | Served from |
|---|---|
| `/` | `index.html` |
| `/about` | `pages/about.html` |
| `/taxation` | `pages/taxation.html` |
| `/assets/css/style.css` | `assets/css/style.css` |
| `/about.html` | 301 redirect to `/about` |
| `/admin`, `/client`, `/partner`, `/portal` | the Next.js portal |

`server.js` holds this mapping in `resolvePublicPath()`; `vercel.json` expresses the same rules as
rewrites. Three consumers must stay in step with it: `server.js`, `vercel.json`, and
`tests/helpers/site-paths.js`.

Put a new public page in `pages/` and link it as `/<name>`. Anything that is not a public page
belongs in `tests/`, `scripts/`, `docs/`, `dev/` or `dashboard/`.

## Quick start

```powershell
node server.js       # http://localhost:8765
```

A plain static server will not work: clean URLs such as `/about` need `server.js` to map them to
`pages/about.html`. With `server.js` running:

| URL | File | Role |
|-----|------|------|
| `/` | `index.html` | Home |
| `/about` | `pages/about.html` | About |
| `/contact` | `pages/contact.html` | Contact |
| `/faq` | `pages/faq.html` | FAQ (accordion) |
| `/pricing` | `pages/pricing.html` | Pricing |
| `/checkup` | `pages/checkup.html` | Business health checkup wizard |
| `/terms-conditions` | `pages/terms-conditions.html` | Terms & conditions |
| `/legacy-admin` | `pages/legacy-admin.html` | Previous single-page admin panel |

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
- **Paths:** Always `/assets/...` (site-absolute), so pages can move folders freely.

`style.css` and `main.js` are identical across all shipped pages (SHA-256 verified during merge).

## Page-specific assets (merged into `assets/`)

| Area | Notable files |
|------|----------------|
| **Home** (`index.html`) | `video/video-bg3.mp4`, `home6/*`, hero/blog/client assets |
| **About** | `about-mission-section-img.jpg`, testimonial/people images, `js/chart-custom.js` |
| **FAQ / Contact / Pricing / Terms** | shared header/footer assets only |
| **Service pages** | `home6/services-*.jpg`, `business-challenges/*`, `why-choose-us/*` |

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
npm run verify:structure   # layout, dead files, asset usage, link integrity, docs
npm run audit              # every /assets/... path resolves on disk
npm test                   # all regression, E2E, AI-flow and chatbot suites
npm run index:chatbot      # chatbot retrieval evaluation
npm run smoke              # spawn server, exercise the full HTTP flow
```

`npm run verify:structure` is the oracle for `GATES.md`. It fails if a public page escapes into the
root, if a deleted stub reappears, if an asset on disk is referenced nowhere, if a page link dangles,
or if the README drifts from the real tree.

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
- Tax / IPR / Loan / Registration pages: breadcrumbs, service navigation and consultation CTAs.

## Where to edit

| Goal | Location |
|------|----------|
| Page markup | `pages/<name>.html` (home is `./index.html`) |
| URL routing | `resolvePublicPath()` in `server.js`, plus the rewrites in `vercel.json` |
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

| Script | Purpose |
|---|---|
| `audit-assets.py` | Verifies every `/assets/...` reference resolves (`npm run audit`) |
| `verify-structure.js` | Layout, dead-file, asset-usage, link and docs checks (`npm run verify:structure`) |
| `build-dashboard.js` | Builds `dashboard/` from the `postinstall` hook on hosts that run `server.js` |
| `build-how-we-work.js` | Regenerates `pages/how-we-work.html` |
| `rewrite-clean-url-links.js` | One-off migration that turned `.html` links into clean URLs |
| `generate-handover-pdf.js` | Renders the handover report PDF (`npm run handover`) |


`dev/_preview-icons.html` is an internal icon preview page. It uses site-absolute `/assets/...` links
and is excluded from deploy via `.vercelignore`.