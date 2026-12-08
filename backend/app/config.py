import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    gemini_api_key: str = ""
    jwt_secret: str = "foundit-dev-jwt-secret-key-2026-secure-32b"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 72
    database_url: str = f"sqlite:///{(BASE_DIR / 'foundit.db').as_posix()}"
    upload_dir: str = str(BASE_DIR / "uploads")
    match_min_score: float = 0.52
    auto_verify_threshold: float = 0.80

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
if not os.environ.get("VERCEL"):
    try:
        Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    except OSError:
        settings.upload_dir = "/tmp/uploads"
        Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
