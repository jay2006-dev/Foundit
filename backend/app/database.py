import os
import threading
from datetime import datetime, timezone
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

from app.config import settings


def _normalize_db_url(url: str) -> str:
    url = (url or "").strip().strip("'").strip('"')
    if url.startswith("psql "):
        url = url[5:].strip().strip("'").strip('"')
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql+psycopg2://"):
        return url.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    if os.environ.get("VERCEL") and (not url or (url.startswith("sqlite:///") and not url.startswith("sqlite:////tmp"))):
        return "sqlite:////tmp/foundit.db"
    return url


db_url = _normalize_db_url(settings.database_url)
is_sqlite = db_url.startswith("sqlite")

engine_kwargs = {"future": True}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
elif os.environ.get("VERCEL"):
    engine_kwargs["poolclass"] = NullPool
    engine_kwargs["pool_pre_ping"] = True
else:
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

_engine_init_error = None
try:
    engine = create_engine(db_url, **engine_kwargs)
except Exception as exc:
    _engine_init_error = f"{type(exc).__name__}: {exc}"
    is_sqlite = True
    engine = create_engine("sqlite:////tmp/foundit_fallback.db" if os.environ.get("VERCEL") else "sqlite:///./foundit.db", connect_args={"check_same_thread": False}, future=True)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def utc_now() -> datetime:
    """Return timezone-stripped UTC datetime compatible with existing naive SQL columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)

_init_lock = threading.Lock()
_db_bootstrapped = False


def _ensure_additive_columns() -> None:
    """Safely add new Phase-2 columns to existing SQLite/PostgreSQL tables without dropping data."""
    inspector = inspect(engine)
    if "item_reports" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("item_reports")}
    additions = [
        ("latitude", "DOUBLE PRECISION" if not is_sqlite else "FLOAT"),
        ("longitude", "DOUBLE PRECISION" if not is_sqlite else "FLOAT"),
        ("moderation_status", "VARCHAR(30) DEFAULT 'active'"),
        ("custody_status", "VARCHAR(30) DEFAULT 'none'"),
    ]
    with engine.begin() as conn:
        for col_name, col_type in additions:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE item_reports ADD COLUMN {col_name} {col_type}"))


def init_db():
    from app import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    _ensure_additive_columns()


def ensure_bootstrapped():
    global _db_bootstrapped
    if _db_bootstrapped:
        return
    with _init_lock:
        if _db_bootstrapped:
            return
        if _engine_init_error:
            raise RuntimeError(f"Database engine failed to initialize: {_engine_init_error}")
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
