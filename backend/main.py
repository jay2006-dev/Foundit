import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import SessionLocal, init_db
from app.routers import agents, auth, chat, items, matches, recovery, verification
from app.seed import ensure_demo_users


def _bootstrap():
    init_db()
    db = SessionLocal()
    try:
        ensure_demo_users(db)
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    _bootstrap()
    yield


app = FastAPI(
    title="FoundIt — Agentic Multimodal Lost & Found API",
    version="1.0.0",
    lifespan=lifespan,
)

# Also ensure tables exist on serverless cold starts where lifespan may be bypassed
if os.environ.get("VERCEL"):
    _bootstrap()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if not os.environ.get("VERCEL") and os.path.isdir(settings.upload_dir):
    app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

app.include_router(auth.router, prefix="/api")
app.include_router(items.router, prefix="/api")
app.include_router(matches.router, prefix="/api")
app.include_router(verification.router, prefix="/api")
app.include_router(recovery.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(agents.router, prefix="/api")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "FoundIt Agentic Lost & Found",
        "serverless": bool(os.environ.get("VERCEL")),
    }


# Serve built Vite SPA in single-container deployments (e.g. Google Cloud Run)
_static_dir = os.environ.get("STATIC_FRONTEND_DIR")
if _static_dir and Path(_static_dir).is_dir():
    _static_path = Path(_static_dir)
    _assets_dir = _static_path / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (_static_path / full_path).resolve()
        if full_path and candidate.is_file() and _static_path.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        return FileResponse(str(_static_path / "index.html"))
