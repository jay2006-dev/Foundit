import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'test_phase2.db').as_posix()}"
os.environ["GEMINI_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.security import rate_limiter  # noqa: E402
from app.services.matching_engine import compute_location_similarity  # noqa: E402
from main import app  # noqa: E402


def setup_module():
    rate_limiter.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module():
    engine.dispose()
    test_db = BACKEND_DIR / "test_phase2.db"
    if test_db.exists():
        test_db.unlink()


def test_haversine_geo_distance_and_zone_fallback():
    same_spot = compute_location_similarity(
        "Central Library",
        "Reading Room",
        lat1=28.6139,
        lon1=77.2090,
        lat2=28.6141,
        lon2=77.2091,
    )
    far_spot = compute_location_similarity(
        "Central Library",
        "Metro Station",
        lat1=28.6139,
        lon1=77.2090,
        lat2=28.7041,
        lon2=77.1025,
    )
    zone_fallback = compute_location_similarity("Library Reading Room", "Central Library")
    assert same_spot == 1.0
    assert far_spot is not None and far_spot < 0.3
    assert zone_fallback is not None and zone_fallback >= 0.85


def test_admin_moderation_custody_and_audit_logs():
    client = TestClient(app)

    seed_res = client.post("/api/demo/seed")
    assert seed_res.status_code == 200

    owner_tok = client.post("/api/auth/demo-login/owner").json()["access_token"]
    admin_tok = client.post("/api/auth/demo-login/admin").json()["access_token"]

    # Non-admin must be blocked from admin console endpoints
    forbidden = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {owner_tok}"})
    assert forbidden.status_code == 403

    admin_headers = {"Authorization": f"Bearer {admin_tok}"}
    stats = client.get("/api/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["total_items"] >= 1

    items = client.get("/api/admin/items", headers=admin_headers).json()
    item_id = items[0]["id"]

    # Custody intake & moderation action logging
    custody = client.post(
        f"/api/admin/items/{item_id}/moderate",
        json={"action": "custody_receive", "reason": "Turned in at main desk"},
        headers=admin_headers,
    )
    assert custody.status_code == 200
    assert custody.json()["custody_status"] == "in_custody"

    invalid = client.post(
        f"/api/admin/items/{item_id}/moderate",
        json={"action": "invalid_action"},
        headers=admin_headers,
    )
    assert invalid.status_code == 400

    logs = client.get("/api/admin/audit-logs", headers=admin_headers)
    assert logs.status_code == 200
    assert any(log["action"] == "custody_receive" and log["target_item_id"] == item_id for log in logs.json())


def test_rate_limiter_enforces_window():
    rate_limiter.reset()
    client = TestClient(app)
    for _ in range(15):
        client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    blocked = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert blocked.status_code == 429
    rate_limiter.reset()
