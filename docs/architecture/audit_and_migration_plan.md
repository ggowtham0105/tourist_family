# YatraVerse AI — Repository Audit, Bug Analysis & Migration Plan

## 1. Existing Repository Inspection

### 1.1 Two Diverged Codebases Identified
1. **Remote GitHub & Live Vercel Deployment (`https://github.com/ggowtham0105/tourist_family`, `https://tourist-family-i6za.vercel.app/`)**
   - Stack: Vanilla HTML5/CSS3/JS (`index.html`, 1,829 lines), `Marked.js`, `DOMPurify`, runtime `env.js`, `.env.example`, `README.md`.
   - Integrations:
     - Direct client-side Supabase PostgREST queries against `districts`, `places`, and `guides` tables (`https://yljiexsrnjzyfjgplpvg.supabase.co`).
     - Direct client-side CrewAI Cloud API calls (`/inputs`, `/kickoff`, `/status/{id}`) to `https://namma-tn-guide-tourist-guide-generator-v1-1-10ae4218.crewai.com`.
2. **Local Workspace (`D:\tourist_guide`)**
   - Stack: Single-page HTML/CSS/JS (`index.html`, 4,295 lines), Leaflet.js + OpenStreetMap, QRCode.js, Vercel serverless functions (`api/generate.js`, `api/guide.js`), Node local dev server (`dev_server.js`), `vercel.json`, `mock_guide.json`, `README.md`.
   - Not initialized with `.git` locally; contained unpushed upgrades over the remote `main` branch.

### 1.2 Live Infrastructure Verification (Phase 1 Check)
- **Supabase (`yljiexsrnjzyfjgplpvg.supabase.co`)**: DNS resolution currently fails (`getaddrinfo failed`), indicating the legacy free-tier Supabase project is paused or deleted. No live Supabase records can be pulled from that host without re-provisioning or updating `.env`.
- **CrewAI Cloud (`namma-tn-guide-tourist-guide-generator-v1-1-10ae4218.crewai.com`)**: Live (`GET /inputs` returns `200 OK`). Returns expected input keys plus 11 prompt-template placeholder keys caused by unescaped JSON braces in upstream agent prompts (`CREWAI_REQUIRED_PLACEHOLDERS` workaround in `api/generate.js`).

---

## 2. Currently Working Features (Preserved)
1. **Curated 38 Tamil Nadu Districts Directory**: English + Tamil names, regional taglines, coordinates, and search aliases (`index.html`).
2. **Multilingual Search**: Live search by English name, Tamil script (`மதுரை`), and colloquial aliases (`Nellai`, `Trichy`, `Tanjore`, `Ooty`).
3. **Bilingual EN/TA Switcher**: Instant UI translation without page reload.
4. **Geolocation ("What's Near Me?")**: Browser GPS + Haversine distance calculation with graceful fallback on permission denial.
5. **7-Stage Generation Progress Stepper** & `localStorage` preference persistence.
6. **Interactive Leaflet Route Map**: Numbered markers, route polylines, and strict separation of stops missing verified coordinates (`unverifiedCoordsBox`).
7. **Export & Share Tools**: Shareable `/guide/:district/:id` URLs, Web Share API, clipboard copy, QR code modal, and `@media print` PDF stylesheet.
8. **CrewAI Cloud Adapter**: Async `/kickoff` + `/status/{id}` polling and schema normalization (`api/generate.js`).

---

## 3. Broken Features, Security Findings & Technical Debt

| Severity | Finding | Location | Fix Strategy |
| :--- | :--- | :--- | :--- |
| **Critical (Security)** | Hardcoded CrewAI Bearer Token (`73e786169942`) and Supabase keys committed in code/docs | `api/generate.js`, `dev_server.js`, `README.md`, remote `env.js`/`.env.example` | Move all secrets to `.env` (gitignored), provide clean `.env.example` template, read exclusively from `process.env` / server settings. |
| **Critical (Data)** | Dead Supabase host & zero server-side persistence for generated trips | Remote `env.js`, `api/guide.js` | Provision normalized 20-table PostgreSQL/PostGIS schema + Supabase migration SQL + SQLAlchemy persistence layer with local SQLite fallback for dev/tests. |
| **High (Bug)** | Broken/truncated SRI `integrity` hash on Leaflet CSS stylesheet | `index.html:16` | Remove invalid hash and bundle Leaflet cleanly in React + Vite. |
| **High (XSS/Bug)** | Unescaped HTML-entity quote inside inline `onclick="focusMapStop(..., '${escapeHtml(stop.name)}')"` breaks on apostrophes | `index.html:3881` | Replace inline `onclick` interpolation with `data-*` attributes + delegated event listeners and React components. |
| **Medium (UX/Truthfulness)** | `index.html:3568` unconditionally sends `'x-mock-mode': 'true'`, and `api/generate.js` `generateFallbackPreview()` fabricates Madurai coordinates (`9.9195, 78.1193`) for any district | `index.html:3568`, `api/generate.js:380-462` | Remove unconditional `x-mock-mode`, return explicit `503` when upstream AI is unconfigured, never invent coordinates for other districts. |
| **Medium (Bug)** | Typo `"சிவகflow"` in Virudhunagar Tamil alias | `index.html:2783` | Correct to `"சிவகாசி"`. |
| **Medium (Dev Server)** | Unknown `/api/*` paths fall through to serving `index.html` | `dev_server.js:98-101` | Return proper JSON `404` for unmatched `/api/*` routes and auto-load `.env`. |
| **High (Architecture)** | Monolithic 4,295-line `index.html`, Tamil Nadu-only data model, no backend REST API, no auth, no ETL pipeline, no automated tests | Entire workspace | Execute staged 10-phase migration into `frontend/`, `backend/`, `data-engineering/`, `database/`, and `tests/`. |

---

## 4. Target Architecture & Migration Plan

### 4.1 Directory Layout
```
tourist_guide/
├── frontend/               # React 19 + Vite + TypeScript + Tailwind CSS + Framer Motion
├── backend/                # FastAPI + Pydantic + SQLAlchemy + CrewAI + Google Maps / Weather services
├── data-engineering/       # Python ETL pipeline (Extract -> Raw -> Transform -> Validate -> Deduplicate -> Load -> Monitor)
├── database/               # SQL migrations (20 tables, PostGIS geography, RLS policies)
├── tests/                  # Backend, ETL, integration, API failure & security tests
├── docs/                   # Architecture, API, and database documentation
├── api/                    # Legacy/Vercel serverless bridge preserved during transition
└── backup/legacy_namma_tn/ # Verified pre-migration snapshot of original Namma TN Guide
```

### 4.2 Prioritized 10-Phase Implementation Checklist
- [x] **Phase 1**: Repository audit, backup snapshot, git initialization, `.gitignore`, `.env.example`, security & baseline bug fixes (`index.html`, `api/generate.js`, `dev_server.js`).
- [x] **Phase 2**: Database schema migration for all 20 India-wide tables (`states` through `data_ingestion_logs`) with PostGIS & Supabase RLS (`database/migrations/`).
- [x] **Phase 3**: Python ETL & validation pipeline (`data-engineering/scripts/`) seeding all 28 States + 8 UTs + 38 TN districts + curated India-wide verified destinations.
- [x] **Phase 4**: FastAPI backend (`backend/app/`) with Pydantic validation, JWT auth, RBAC, rate limiting, and structured JSON logging.
- [x] **Phase 5**: 7-agent CrewAI trip planning workflow + CrewAI Cloud fallback + multilingual AI Travel Assistant (`en`, `ta`).
- [x] **Phase 6**: Maps, Google Maps Platform Routes/Places interface + Leaflet/OSM interactive map + Local Discovery without fabricated distances/prices.
- [x] **Phase 7**: React 19 + Vite + TypeScript + Tailwind CSS frontend (`Home`, `Explore India`, `State Pages`, `Destination Detail`, `AI Trip Planner`, `Interactive Map`, `AI Travel Assistant`).
- [x] **Phase 8**: Authentication, User Dashboard (saved destinations, trips, sharing, PDF export) and deterministic Travel Budget Manager (group splits, budget vs actual charts).
- [x] **Phase 9**: Role-protected Admin Dashboard (verification queue, source tracking, duplicate detection, review moderation, ETL monitoring, live DB analytics).
- [x] **Phase 10**: Comprehensive automated test suite (`pytest` + `vitest`), frontend production build (`vite build`), and Vercel/FastAPI deployment configs.
