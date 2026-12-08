import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# Ensure backend directory is on sys.path regardless of serverless CWD
_BACKEND_DIR = str(Path(__file__).resolve().parent)
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import ensure_bootstrapped, is_sqlite  # noqa: E402
from app.routers import agents, auth, chat, items, matches, recovery, verification  # noqa: E402


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_bootstrapped()
    yield


app = FastAPI(
    title="FoundIt — Agentic Multimodal Lost & Found API",
    version="1.0.0",
    lifespan=lifespan,
)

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
    db_status = "ok"
    db_error = None
    try:
        ensure_bootstrapped()
    except Exception as exc:
        db_status = "error"
        db_error = f"{type(exc).__name__}: {str(exc)[:180]}"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "service": "FoundIt Agentic Lost & Found",
        "serverless": bool(os.environ.get("VERCEL")),
        "database_driver": "sqlite" if is_sqlite else "postgresql",
        "db_status": db_status,
        "db_error": db_error,
    }
