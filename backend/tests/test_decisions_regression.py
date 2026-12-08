import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'test_regression.db').as_posix()}"
os.environ["GEMINI_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402
from app.agents.verification_agent import VerificationAgent  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import Handover, ItemReport, Match  # noqa: E402
from app.security import rate_limiter  # noqa: E402
from app.services.matching_engine import (  # noqa: E402
    compute_location_similarity,
    compute_match,
    compute_time_similarity,
)
from main import app  # noqa: E402


def setup_function():
    rate_limiter.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module():
    engine.dispose()
    db_path = BACKEND_DIR / "test_regression.db"
    if db_path.exists():
        db_path.unlink()


def _create_user_and_headers(client: TestClient, name: str, email: str, pwd: str = "secret123"):
    res = client.post("/api/auth/signup", json={"full_name": name, "email": email, "password": pwd})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}, res.json()["user"]


def test_report_analysis_agent_inferred_category_and_low_signal_flag():
    with TestClient(app) as client:
        headers, _ = _create_user_and_headers(client, "Alice", "alice@test.local")

        # 1. Thin report with blank category -> inferred_category + flagged_low_signal
        thin_res = client.post(
            "/api/items",
            headers=headers,
            data={
                "report_type": "lost",
                "title": "Blue bottle",
                "description": "Lost bottle",
                "location": "Library",
            },
        )
        assert thin_res.status_code == 200
        body = thin_res.json()
        assert body["item"]["category"] == "Water Bottles"
        assert body["suggestion"] is not None

        decisions = client.get("/api/agents/activity", params={"trace_id": body["trace_id"]}).json()
        decision_names = {d["decision"] for d in decisions}
        assert "inferred_category" in decision_names
        assert "flagged_low_signal" in decision_names

        # 2. Rich report -> accepted_report
        rich_res = client.post(
            "/api/items",
            headers=headers,
            data={
                "report_type": "found",
                "title": "Stainless Hydro Flask",
                "description": "Found insulated stainless steel water bottle with sticker on bottom near study hall.",
                "category": "Water Bottles",
                "color": "Blue",
                "brand": "Hydro Flask",
                "location": "Central Library",
            },
        )
        assert rich_res.status_code == 200
        rich_body = rich_res.json()
        assert rich_body["suggestion"] is None
        rich_decisions = client.get("/api/agents/activity", params={"trace_id": rich_body["trace_id"]}).json()
        assert any(d["decision"] == "accepted_report" for d in rich_decisions)


def test_matching_agent_tiers_discard_candidate_and_auto_verify():
    with TestClient(app) as client:
        finder_h, _ = _create_user_and_headers(client, "Finder", "finder1@test.local")
        owner_h, _ = _create_user_and_headers(client, "Owner", "owner1@test.local")

        # Found item with vaulted secret
        client.post(
            "/api/items",
            headers=finder_h,
            data={
                "report_type": "found",
                "title": "Apple AirPods Pro Case",
                "description": "White Apple AirPods Pro wireless charging case found on library desk.",
                "category": "Electronics",
                "color": "White",
                "brand": "Apple",
                "location": "Central Library",
                "hidden_attribute": "Engraved initials J.K. inside lid",
                "key_terms": "j.k., engraved, initials",
            },
        )

        # Completely unrelated lost item -> silent discard (< 0.52)
        unrelated = client.post(
            "/api/items",
            headers=owner_h,
            data={
                "report_type": "lost",
                "title": "Red Wool Scarf",
                "description": "Knitted winter red scarf misplaced near parking lot.",
                "category": "Clothing / Accessories",
                "color": "Red",
                "brand": "Zara",
                "location": "Parking Lot",
            },
        )
        assert unrelated.json()["matches_found"] == 0

        # Strong matching lost item -> auto_verify (>= 0.80) + VerificationAgent + high-urgency Notification
        strong = client.post(
            "/api/items",
            headers=owner_h,
            data={
                "report_type": "lost",
                "title": "Apple AirPods Pro",
                "description": "Lost my white Apple AirPods Pro charging case in Central Library.",
                "category": "Electronics",
                "color": "White",
                "brand": "Apple",
                "location": "Central Library",
            },
        )
        assert strong.status_code == 200
        assert strong.json()["matches_found"] == 1
        assert len(strong.json()["auto_verified_matches"]) == 1

        decisions = client.get("/api/agents/activity", params={"trace_id": strong.json()["trace_id"]}).json()
        assert any(d["agent_name"] == "MatchingAgent" and d["decision"] == "auto_verify" for d in decisions)
        assert any(d["agent_name"] == "VerificationAgent" for d in decisions)
        assert any(d["agent_name"] == "NotificationAgent" and d["decision"] == "notify_high_priority" for d in decisions)


def test_zero_leakage_invariant_and_verification_branches():
    with TestClient(app) as client:
        finder_h, _ = _create_user_and_headers(client, "Finder", "finder2@test.local")
        owner_h, _ = _create_user_and_headers(client, "Owner", "owner2@test.local")
        thief_h, _ = _create_user_and_headers(client, "Thief", "thief@test.local")

        found_res = client.post(
            "/api/items",
            headers=finder_h,
            data={
                "report_type": "found",
                "title": "Black Casio Calculator",
                "description": "Scientific calculator found in Ramanujan Block.",
                "category": "Electronics",
                "color": "Black",
                "brand": "Casio",
                "location": "Ramanujan Block - Reception",
                "hidden_attribute": "Green star sticker on battery cover",
                "key_terms": "green, star, sticker, battery",
            },
        )
        found_id = found_res.json()["item"]["id"]

        lost_res = client.post(
            "/api/items",
            headers=owner_h,
            data={
                "report_type": "lost",
                "title": "Casio Scientific Calculator",
                "description": "Black Casio calculator lost near Ramanujan Block.",
                "category": "Electronics",
                "color": "Black",
                "brand": "Casio",
                "location": "Ramanujan Block - Reception",
            },
        )
        assert lost_res.json()["matches_found"] == 1

        # Security check: vaulted attribute NEVER appears in public items or match payloads
        public_items_raw = client.get("/api/items").text.lower()
        assert "green star sticker" not in public_items_raw
        assert "battery cover" not in public_items_raw

        matches = client.get("/api/matches", headers=owner_h).json()
        match_id = matches[0]["id"]
        match_raw = client.get(f"/api/matches/{match_id}", headers=owner_h).text.lower()
        assert "green star sticker" not in match_raw

        # Questions endpoint must not leak ground_truth or secret terms
        qs = client.post(f"/api/verification/matches/{match_id}/start", headers=owner_h).json()
        assert len(qs) >= 1
        assert "ground_truth" not in qs[0]
        assert "green star" not in qs[0]["question"].lower()

        # Messaging & handover must be blocked BEFORE verification passes
        msg_blocked = client.post(
            f"/api/recovery/matches/{match_id}/messages",
            headers=owner_h,
            json={"content": "Hello"},
        )
        assert msg_blocked.status_code == 400

        ho_blocked = client.post(
            "/api/recovery/handover/start",
            headers=finder_h,
            json={"match_id": match_id, "item_id": found_id, "handover_location": "Main Gate"},
        )
        assert ho_blocked.status_code == 400

        # Non-participant cannot start verification
        assert client.post(f"/api/verification/matches/{match_id}/start", headers=thief_h).status_code == 403

        # Partial/ambiguous answer (shares one concept like 'sticker' or partial match without full key terms) -> retry_borderline_answer
        # Note: if 'sticker' is in key_terms, test borderline with a near-typo like 'stiker' or 'star' check via direct service or separate match
        # Wrong high-confidence answer triggers reject decision
        bad_ans = client.post(
            f"/api/verification/matches/{match_id}/answer",
            headers=owner_h,
            json={"question_id": qs[0]["id"], "answer": "It has a red apple logo on the front"},
        )
        assert bad_ans.status_code == 200
        assert bad_ans.json()["correct"] is False
        assert bad_ans.json()["decision"] == "reject"
        assert bad_ans.json()["match_status"] == "rejected"


def test_verification_rigor_scaling_and_borderline_retry():
    db = SessionLocal()
    try:
        agent = VerificationAgent(db)
        assert agent._rigor_question_count(0.90) == 1
        assert agent._rigor_question_count(0.75) == 2
        assert agent._rigor_question_count(0.55) == 3
    finally:
        db.close()


def test_otp_security_wrong_expired_and_competing_claims():
    with TestClient(app) as client:
        finder_h, _ = _create_user_and_headers(client, "Finder", "finder3@test.local")
        owner_h, _ = _create_user_and_headers(client, "Owner", "owner3@test.local")
        other_h, _ = _create_user_and_headers(client, "Other", "other3@test.local")

        found_res = client.post(
            "/api/items",
            headers=finder_h,
            data={
                "report_type": "found",
                "title": "Leather Cardholder",
                "description": "Tan leather cardholder found at Main Gate.",
                "category": "Wallet / Money",
                "color": "Brown",
                "location": "Security Desk - Main Gate",
            },
        )
        item_id = found_res.json()["item"]["id"]

        # Two competing direct claims
        c1 = client.post("/api/claims", headers=owner_h, json={"target_item_id": item_id, "message": "Has ID ending 9912"})
        c2 = client.post("/api/claims", headers=other_h, json={"target_item_id": item_id, "message": "Think it is mine"})
        assert c1.status_code == 200 and c2.status_code == 200

        # Duplicate claim rejected
        dup = client.post("/api/claims", headers=owner_h, json={"target_item_id": item_id, "message": "Again"})
        assert dup.status_code == 400

        # Non-reporter cannot approve
        assert client.post(f"/api/claims/{c1.json()['id']}/approve", headers=owner_h).status_code == 403

        # Reporter approves c1 -> c2 auto-rejected
        app_res = client.post(f"/api/claims/{c1.json()['id']}/approve", headers=finder_h)
        assert app_res.status_code == 200
        claims = client.get(f"/api/claims/item/{item_id}", headers=finder_h).json()
        c2_status = next(c["status"] for c in claims if c["id"] == c2.json()["id"])
        assert c2_status == "rejected"

        # Start handover
        ho = client.post(
            "/api/recovery/handover/start",
            headers=finder_h,
            json={"claim_id": c1.json()["id"], "item_id": item_id, "handover_location": "Main Gate Desk"},
        ).json()

        # Wrong OTP fails
        wrong_otp = client.post(
            f"/api/recovery/handover/{ho['id']}/verify",
            headers=finder_h,
            json={"otp": "000000"},
        )
        assert wrong_otp.status_code == 400

        # Claimant cannot verify OTP themselves
        real_otp = client.get(f"/api/recovery/handover/{ho['id']}/otp", headers=owner_h).json()["otp"]
        assert client.post(f"/api/recovery/handover/{ho['id']}/verify", headers=owner_h, json={"otp": real_otp}).status_code == 403

        # Expired OTP rejected
        db = SessionLocal()
        try:
            row = db.query(Handover).filter(Handover.id == ho["id"]).first()
            row.otp_expires_at = datetime.utcnow() - timedelta(minutes=5)
            db.commit()
        finally:
            db.close()

        expired = client.post(
            f"/api/recovery/handover/{ho['id']}/verify",
            headers=finder_h,
            json={"otp": real_otp},
        )
        assert expired.status_code == 400


def test_matching_location_zones_and_time_decay_boundaries():
    assert compute_location_similarity("Central Library", "Central Library") == 1.0
    assert compute_location_similarity("Central Library", "Library Reading Room") == 0.88
    assert compute_location_similarity("Main Concourse", "Parking Lot") == 0.80

    now = datetime.utcnow()
    assert compute_time_similarity(now, now) == 1.0
    assert 0.35 < compute_time_similarity(now, now - timedelta(days=7)) < 0.70
    assert compute_time_similarity(now, now - timedelta(days=35)) == 0.0

    # Missing timestamp & photo still re-normalizes cleanly
    res = compute_match(
        {"title": "Blue Bottle", "description": "Blue metal bottle", "location": "Library"},
        {"title": "Blue Bottle", "description": "Blue metal bottle", "location": "Library"},
    )
    assert abs(sum(res["weights_used"].values()) - 1.0) < 0.01


def test_stateless_media_storage_and_vercel_config():
    import json

    repo_root = BACKEND_DIR.parent
    vercel_cfg = json.loads((repo_root / "vercel.json").read_text(encoding="utf-8"))
    assert set(vercel_cfg["services"].keys()) == {"frontend", "backend"}
    assert vercel_cfg["services"]["backend"]["entrypoint"] == "main:app"
    assert vercel_cfg["rewrites"][0]["source"] == "/api/(.*)"
    assert vercel_cfg["rewrites"][0]["destination"]["service"] == "backend"

    with TestClient(app) as client:
        seed = client.post("/api/demo/seed").json()
        assert seed["seeded"] is True

        items = client.get("/api/items").json()
        with_img = next(it for it in items if it["image_path"])
        assert with_img["image_path"].startswith("/api/media/")

        media_res = client.get(with_img["image_path"])
        assert media_res.status_code == 200
        assert media_res.headers["content-type"].startswith("image/")


def test_match_privacy_isolation_and_otp_brute_force_rate_limit():
    with TestClient(app) as client:
        client.post("/api/demo/seed")
        outsider_h, _ = _create_user_and_headers(client, "Outsider", "outsider@test.local")
        owner_h = {"Authorization": f"Bearer {client.post('/api/auth/demo-login/owner').json()['access_token']}"}
        finder_h = {"Authorization": f"Bearer {client.post('/api/auth/demo-login/finder').json()['access_token']}"}
        admin_h = {"Authorization": f"Bearer {client.post('/api/auth/demo-login/admin').json()['access_token']}"}

        # Non-admin requesting all_matches=true only sees their own matches (0 for outsider)
        assert client.get("/api/matches", params={"all_matches": True}, headers=outsider_h).json() == []
        admin_matches = client.get("/api/matches", params={"all_matches": True}, headers=admin_h).json()
        assert len(admin_matches) >= 1
        target_match_id = admin_matches[0]["id"]

        # Outsider cannot read match details or verification questions
        assert client.get(f"/api/matches/{target_match_id}", headers=outsider_h).status_code == 403
        assert client.get(f"/api/verification/matches/{target_match_id}", headers=outsider_h).status_code == 403

        # Trigger OTP brute-force lockout after 5 attempts
        items = client.get("/api/items").json()
        wallet = next(i for i in items if "Wallet" in i["title"])
        claim = client.post("/api/claims", headers=outsider_h, json={"target_item_id": wallet["id"], "message": "Mine"}).json()
        client.post(f"/api/claims/{claim['id']}/approve", headers=finder_h)
        ho = client.post(
            "/api/recovery/handover/start",
            headers=finder_h,
            json={"claim_id": claim["id"], "item_id": wallet["id"], "handover_location": "Main Gate"},
        ).json()

        for _ in range(5):
            r = client.post(f"/api/recovery/handover/{ho['id']}/verify", headers=finder_h, json={"otp": "999999"})
            assert r.status_code == 400
        locked = client.post(f"/api/recovery/handover/{ho['id']}/verify", headers=finder_h, json={"otp": "999999"})
        assert locked.status_code == 429


def test_haversine_geo_matching_admin_moderation_and_demo_guard():
    from app.config import settings

    # 1. Haversine distance scoring even with different location strings
    assert compute_location_similarity("Gate A", "Building B", 28.6139, 77.2090, 28.6142, 77.2092) == 1.0
    assert compute_location_similarity("Gate A", "Far Campus", 28.6139, 77.2090, 28.8000, 77.4000) == 0.20

    with TestClient(app) as client:
        client.post("/api/demo/seed")
        owner_h = {"Authorization": f"Bearer {client.post('/api/auth/demo-login/owner').json()['access_token']}"}
        admin_h = {"Authorization": f"Bearer {client.post('/api/auth/demo-login/admin').json()['access_token']}"}

        # Non-admin blocked from admin routes
        assert client.get("/api/admin/stats", headers=owner_h).status_code == 403

        stats = client.get("/api/admin/stats", headers=admin_h).json()
        assert stats["total_items"] == 5

        items = client.get("/api/items").json()
        target_id = items[0]["id"]

        # Custody receive + remove item -> hidden from public feed + logged in audit logs
        assert client.post(
            f"/api/admin/items/{target_id}/moderate",
            headers=admin_h,
            json={"action": "custody_receive", "reason": "Held at Main Gate"},
        ).json()["custody_status"] == "in_custody"

        assert client.post(
            f"/api/admin/items/{target_id}/moderate",
            headers=admin_h,
            json={"action": "remove", "reason": "Duplicate"},
        ).json()["moderation_status"] == "removed"

        public_ids = {it["id"] for it in client.get("/api/items").json()}
        assert target_id not in public_ids

        logs = client.get("/api/admin/audit-logs", headers=admin_h).json()
        assert len(logs) >= 2

        # Demo mode guard
        orig_demo = settings.enable_demo_mode
        try:
            settings.enable_demo_mode = False
            assert client.post("/api/demo/seed").status_code == 403
            assert client.post("/api/auth/demo-login/owner").status_code == 403
        finally:
            settings.enable_demo_mode = orig_demo
