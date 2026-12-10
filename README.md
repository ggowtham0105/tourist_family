# YatraVerse AI · Tourist Family

**Discover India. Create Memories. Travel Your Way.**

YatraVerse AI (Tourist Family platform) is the India-wide evolution of **Namma TN Guide**. It preserves all 38 curated Tamil Nadu districts, bilingual English/Tamil support, Leaflet interactive routing, QR/shareable itinerary links, Markdown (`.md`) & Print PDF export, and CrewAI Cloud integration while scaling to **all 28 Indian States and 8 Union Territories** with **123 unique verified Wikimedia Commons photos**, backed by a **FastAPI** API server, **Supabase PostgreSQL + PostGIS** schema, a **7-stage Python ETL pipeline**, **Google Maps / OpenStreetMap routing & local discovery**, **deterministic INR budget management**, and **role-protected Admin governance**.

---

## Architecture Overview

```
tourist_guide/
├── frontend/               # React 19 + Vite + TypeScript + Tailwind CSS + Framer Motion + Leaflet
├── backend/                # FastAPI + Pydantic v2 + SQLAlchemy 2.0 + CrewAI Orchestrator + Auth/RBAC
├── data-engineering/       # 7-stage Python ETL pipeline (Extract -> Raw -> Clean -> Validate -> Deduplicate -> Load -> Monitor)
├── database/               # 20-table PostgreSQL + PostGIS + Supabase RLS migrations
├── tests/                  # Pytest backend/ETL/security suite & Vitest frontend unit tests
├── docs/                   # Architecture audit, database schema, and REST API docs
├── api/                    # Preserved legacy Vercel serverless handlers
└── backup/legacy_namma_tn/ # Verified pre-migration backup snapshot of Namma TN Guide
```

---

## Quick Start (Local Development)

### 1. Environment Configuration
Copy `.env.example` to `.env` and fill in any external keys you have (Supabase PostgreSQL `DATABASE_URL`, `GOOGLE_MAPS_API_KEY`, `OPENAI_API_KEY`, `CREWAI_URL`, `CREWAI_BEARER_TOKEN`):
```bash
cp .env.example .env
```
> **Offline / Zero-Key Dev Mode:** When `DATABASE_URL` is unset, FastAPI and the ETL pipeline automatically use local SQLite (`backend/yatraverse.db`). Unconfigured external APIs (`GOOGLE_MAPS_API_KEY`, `OPENAI_API_KEY`, `CREWAI_URL`) degrade transparently with explicit notices—never fabricating road routes, opening hours, or prices.

### 2. Run the Python Data Engineering Pipeline (Seeds 36 States/UTs & 38 TN Districts)
```bash
python -m pip install -r backend/requirements.txt
python data-engineering/scripts/run_pipeline.py
```

### 3. Start the FastAPI Backend
```bash
uvicorn backend.app.main:app --reload --port 8000
```
Open API docs at `http://localhost:8000/api/docs`.

### 4. Start the React 19 Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Database Migrations (Supabase PostgreSQL + PostGIS)
Execute these SQL migrations in order via Supabase SQL Editor or `psql`:
1. `database/migrations/001_initial_yatraverse_schema.sql` — All 20 normalized tables with UUID PKs & PostGIS geography columns.
2. `database/migrations/002_indexes_triggers_rls.sql` — Spatial GIST indexes, automatic PostGIS sync triggers, and Row Level Security (RLS) policies.
3. `database/migrations/003_migrate_legacy_namma_tn.sql` — Non-destructive migration preserving legacy Namma TN Guide records.

---

## Running Tests

### Backend, ETL, Security & Edge-Case Tests
```bash
pytest -v
```

### Frontend Type-Check, Build & Vitest
```bash
cd frontend
npm test
npm run build
```

---

## Deployment
- **Frontend (Vercel):** Connect this repo to Vercel using `vercel.json` (builds `frontend/dist`; configure `BACKEND_API_URL` and optional `VITE_GOOGLE_MAPS_API_KEY`).
- **Backend (Render / Railway / Cloud Run):** Use `render.yaml` (`uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`) and supply `DATABASE_URL`, `SECRET_KEY`, and integration secrets as environment variables.
- **Database (Supabase):** Apply migrations in `database/migrations/` and run `python data-engineering/scripts/run_pipeline.py` with `DATABASE_URL` pointing to Supabase.
