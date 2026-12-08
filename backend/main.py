import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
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
