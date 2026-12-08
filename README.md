# FoundIt AI (RecoverAI) — Autonomous Multimodal Lost & Found Recovery Platform

> **Live Deployment:** https://foundit-one-iota.vercel.app  
> **Repository:** https://github.com/jay2006-dev/Foundit

---

## 1. Chosen Vertical

**Campus & Smart-City Civic Lost & Found Recovery Platform** (`Lost & Found / Trust-Verified Physical Recovery`).  
Lost & found desks on university campuses, transit hubs, and corporate campuses suffer from fragmented spreadsheets, zero photo-semantic matching, social-engineering claim fraud, and unverified handovers. RecoverAI acts as an autonomous, privacy-preserving recovery coordinator for **Owners**, **Finders**, and **Campus Security / Desk Admins**.

---

## 2. Approach & Logic

RecoverAI combines four core architectural pillars:

1. **Multimodal Matching with Dynamic Weight Renormalization (`backend/app/services/matching_engine.py`)**
   - Combines **Text Embeddings / TF-IDF cosine similarity**, **Zone Adjacency + Haversine Geo-Distance**, **Category / Color / Brand attributes**, **Visual Descriptors**, and **Exponential Time Decay**.
   - When optional fields or images are absent, weights over missing signals are automatically renormalized across present modalities so sparse reports are never unfairly penalized.
2. **Zero-Leakage Ownership Verification Vault (`backend/app/agents/verification_agent.py`, `backend/app/routers/verification.py`)**
   - Identifying details supplied at report time (e.g., lockscreen wallpaper, sticker, serial suffix, inside contents) are stored in a non-public vault (`private_attributes`) and excluded from public feed payloads.
   - Claimants answer dynamically generated challenge questions scored by semantic similarity and key-term overlap without exposing vault secrets.
3. **LangGraph Multi-Agent Orchestration (`backend/app/agents/graph.py`)**
   - Every new report invokes a stateful LangGraph `StateGraph`:  
     `ReportAnalysisAgent` → `MatchingAgent` → `VerificationAgent` → `NotificationAgent`.
   - Each step records structured reasoning, confidence scores, and latency into `agent_decisions` (`GET /api/agents/activity`) for full explainability.
4. **Trust-Gated Handover, 6-Digit OTP & Admin Custody (`backend/app/routers/recovery.py`, `backend/app/routers/admin.py`)**
   - Chat unlocks only after ownership verification passes or a direct claim is approved.
   - Physical pickup generates a **SHA-256 hashed 6-digit OTP** shown only to the verified claimant; entering the OTP at handover records a cryptographic **SHA-256 audit receipt**.
   - Campus Security / Desk Admins monitor metrics, flag/restore/remove suspicious listings, log custody intake/release, and inspect immutable `admin_audit_logs`.

---

## 3. How the Solution Works

```text
[User Report Wizard (4 Steps + GPS + Photo)]
                 │
                 ▼
[FastAPI /api/items] ──► [LangGraph Agent Pipeline]
                               │
         ┌─────────────────────┼─────────────────────┐
         ▼                     ▼                     ▼
[ReportAnalysisAgent]   [MatchingAgent]      [NotificationAgent]
(Signal + Vault Split)  (Geo + Text + Visual) (Alerts & Match Pairs)
         │                     │
         ▼                     ▼
  Public Feed (/discover)   Potential Matches (/matches)
                               │
                               ▼
                 [VerificationAgent (/verify)]
                 Zero-leakage Q&A Scoring
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
  Match-Unlocked Chat (/messages)      Handover & 6-Digit OTP (/claims)
                                                  │
                                                  ▼
                                   SHA-256 Return Receipt + Admin Custody Log
```

- **Frontend (`frontend/`)**: React 19 + Vite 6 + Tailwind CSS v4 single-page app with role-based demo switching (`Owner`, `Finder`, `Admin`), responsive sidebar navigation, accessible dialogs/controls, and live API service wrappers (`frontend/src/api/services.js`).
- **Backend (`backend/`)**: FastAPI + SQLAlchemy ORM + LangGraph + JWT authentication + sliding-window rate limiting (`backend/app/security.py`).
- **Persistence**: Local SQLite for zero-config development (`foundit.db`) and PostgreSQL (`StoredMedia` table served via `/api/media/{id}`) for stateless serverless production on Vercel.

---

## 4. Assumptions Made

- **LLM Fallback Resilience**: When `GEMINI_API_KEY` is omitted or external AI quota is unavailable, embedding, report analysis, and verification scoring gracefully fall back to deterministic local extraction and token/Jaccard scoring so core matching and verification never crash.
- **Location Precision**: Reporters may provide either structured campus/city zones, optional browser GPS (`latitude` / `longitude`), or both; matching dynamically prioritizes Haversine distance when coordinates exist and falls back to zone-adjacency tables otherwise.
- **Role Trust Model**: `Owner` and `Finder` accounts can self-register or use demo sign-in when `ENABLE_DEMO_MODE=true`; security-desk custody and moderation routes enforce `admin` role checks, while OTP retrieval and verification enforce strict claimant vs. holder checks.
- **Serverless Storage**: Because serverless hosts (such as Vercel) have ephemeral filesystems, uploaded images are persisted directly in the database (`StoredMedia`) rather than relying solely on local disk storage.

---

## 5. Quick Start & Verification

### Backend
```powershell
cd c:\Foundit\backend
.\.venv\Scripts\uvicorn main:app --reload --port 8000
```

### Frontend
```powershell
cd c:\Foundit\frontend
npm run dev
```

Or launch both together via `.\start.ps1`. Open `http://localhost:5173`, click **Seed Demo**, and switch between **Owner**, **Finder**, and **Admin** in the top bar.

### Automated Tests & Checks
```powershell
# Backend test suite (pytest)
c:\Foundit\backend\.venv\Scripts\pytest c:\Foundit\backend\tests -v

# Frontend unit tests & production bundle check
cd c:\Foundit\frontend
npm test
npm run build
```

---

## 6. Deploying to Vercel

1. Push to a public single-branch GitHub repository (`main`, `< 10 MB`).
2. Import the repository in **Vercel** (`vercel.json` routes `/api/*` to FastAPI and `/*` to `frontend/dist`).
3. Configure Environment Variables in Vercel:
   - `DATABASE_URL` — PostgreSQL connection string (Neon / Supabase)
   - `GEMINI_API_KEY` — Gemini API key *(optional; deterministic fallback active if omitted)*
   - `JWT_SECRET` — 32+ character signing secret
   - `ENABLE_DEMO_MODE` — `true` for interactive role demo, `false` for strict production
