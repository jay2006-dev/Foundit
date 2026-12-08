# FoundIt AI — Agentic Multimodal Lost & Found Recovery Platform

An autonomous Lost & Found platform combining the strongest technical architectures from **Zeteo**, **TRACE**, **iFoundit**, and **LostLink AI**:

- **Multimodal Matching + Dynamic Weight Renormalization** (Zeteo + TRACE): Fuses visual descriptors, semantic text embeddings, location zone adjacency, time decay, and structured attributes—automatically re-normalizing weights when photos or fields are missing.
- **Zero-Leakage Ownership Verification** (TRACE): Stores private identifying attributes in a non-public vault and generates zero-leakage challenge questions with semantic + key-term verification.
- **LangGraph Multi-Agent Orchestration + Decision Logging** (LostLink AI): `ReportAnalysisAgent` → `MatchingAgent` → `VerificationAgent` → `NotificationAgent` orchestrated via LangGraph `StateGraph`, logging every decision and reasoning to `agent_decisions` (`GET /api/agents/activity`).
- **End-to-End Recovery Workflow** (Zeteo + iFoundit): Direct claims, match-unlocked messaging, handover scheduling, **6-digit SHA-256 OTP pickup verification**, and **cryptographic audit receipts**.

## Quick Start

### 1. Backend
```powershell
cd c:\Foundit\backend
.\.venv\Scripts\uvicorn main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd c:\Foundit\frontend
npm run dev
```

Or run both with `.\start.ps1`.

Open `http://localhost:5173`, click **Seed Demo**, and switch between **Owner**, **Finder**, and **Admin** in the top bar.

## Tests
```powershell
c:\Foundit\backend\.venv\Scripts\pytest c:\Foundit\backend\tests -v
```

## Deploying to Render (Free, No Credit Card Required)

This repository includes a [render.yaml](render.yaml) Blueprint and [Dockerfile](Dockerfile) that serve both the React frontend and FastAPI backend from one URL.

1. Create a free PostgreSQL database at [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its `postgresql://...` URL.
2. Sign up at [Render](https://render.com) (no credit card required) → **New + → Blueprint** (or **Web Service → Public Git Repository**).
3. Connect/paste `https://github.com/jay2006-dev/Foundit` (`main`).
4. Enter `DATABASE_URL` (your Neon/Supabase `postgresql://...` URL) and `GEMINI_API_KEY` (`JWT_SECRET` auto-generates via Blueprint).
5. Deploy on the **Free** plan. *(Note: free Render services sleep after 15 minutes of inactivity and take ~30–50s to wake on the first request.)*

## Deploying to Google Cloud Run (Recommended)

A multi-stage [Dockerfile](Dockerfile) builds the React frontend and serves it together with FastAPI on one URL (zero CORS issues, persistent containers for 50–100+ users, no 250 MB serverless limit).

1. Create a free PostgreSQL database ([Neon](https://neon.tech) / [Supabase](https://supabase.com)) or Cloud SQL instance.
2. Deploy directly from `c:\Foundit` with Google Cloud CLI:
   ```powershell
   gcloud run deploy foundit `
     --source . `
     --region asia-south1 `
     --allow-unauthenticated `
     --set-env-vars "DATABASE_URL=postgresql://...,GEMINI_API_KEY=...,JWT_SECRET=..."
   ```

## Deploying to Vercel (50–100+ Users)

SQLite cannot persist across stateless Vercel serverless functions, so production uses **PostgreSQL** (e.g., free [Neon](https://neon.tech) or [Supabase](https://supabase.com) Postgres) while keeping uploaded photos in PostgreSQL (`StoredMedia` served via `/api/media/{id}`).

1. Push this repo to `https://github.com/jay2006-dev/Foundit` (verify `.gitignore` keeps `backend/.env` and `*.db` untracked).
2. Import the repository in **Vercel** (`vercel.json` configures the `frontend` Vite service and `backend` FastAPI service automatically).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `DATABASE_URL` = your Neon/Supabase `postgresql://...` connection string
   - `GEMINI_API_KEY` = your Gemini API key
   - `JWT_SECRET` = a random 32+ character secret string
4. Deploy — Vercel builds `frontend/dist` and serves FastAPI under `/api/*`.

