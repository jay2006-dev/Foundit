import os
import threading
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

from app.config import settings


def _normalize_db_url(url: str) -> str:
    url = (url or "").strip()
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql+psycopg2://"):
        return url.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    if os.environ.get("VERCEL") and url.startswith("sqlite:///") and not url.startswith("sqlite:////tmp"):
        return "sqlite:////tmp/foundit.db"
    return url


db_url = _normalize_db_url(settings.database_url)
is_sqlite = db_url.startswith("sqlite")

engine_kwargs = {"future": True}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
elif os.environ.get("VERCEL"):
    # Serverless best practice: avoid holding pooled connections across frozen lambdas
    engine_kwargs["poolclass"] = NullPool
    engine_kwargs["pool_pre_ping"] = True
else:
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_engine(db_url, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()

_init_lock = threading.Lock()
_db_bootstrapped = False


def init_db():
    from app import models  # noqa: F401
    Base.metadata.create_all(bind=engine)


def ensure_bootstrapped():
    global _db_bootstrapped
    if _db_bootstrapped:
        return
    with _init_lock:
        if _db_bootstrapped:
            return
        init_db()
        from app.seed import ensure_demo_users
        db = SessionLocal()
        try:
            ensure_demo_users(db)
        finally:
            db.close()
        _db_bootstrapped = True


def get_db():
    ensure_bootstrapped()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
