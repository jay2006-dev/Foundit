import os
import sys
from pathlib import Path

# Ensure backend root is on sys.path and use an isolated test DB
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = f"sqlite:///{(BACKEND_DIR / 'test_foundit.db').as_posix()}"
os.environ["GEMINI_API_KEY"] = ""  # Test deterministic offline guarantees

from fastapi.testclient import TestClient  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.security import rate_limiter  # noqa: E402
from app.services.matching_engine import compute_match  # noqa: E402
from app.services.verification import generate_zero_leakage_questions, grade_verification_answer  # noqa: E402
from main import app  # noqa: E402


def setup_module():
    rate_limiter.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module():
    engine.dispose()
    test_db = BACKEND_DIR / "test_foundit.db"
    if test_db.exists():
        test_db.unlink()


def test_dynamic_weight_renormalization_no_photo():
    lost_no_photo = {
        "title": "Grey Notebook Computer",
        "description": "Grey Dell aluminum laptop left in library reading room",
        "category": "Electronics",
        "color": "Grey",
        "brand": "Dell",
        "location": "Library Reading Room",
        "image_embedding": None,
    }
    found_with_photo = {
        "title": "Silver Aluminum Laptop",
        "description": "Silver Dell notebook laptop turned in at Central Library",
        "category": "Electronics",
        "color": "Silver",
        "brand": "Dell",
        "location": "Central Library",
        "image_embedding": [0.1] * 128,
    }
    res = compute_match(lost_no_photo, found_with_photo)
    assert res["visual_score"] is None
    assert "visual" not in res["weights_used"]
    assert abs(sum(res["weights_used"].values()) - 1.0) < 0.01
    assert res["confidence_score"] >= 0.70


def test_zero_leakage_verification_and_anti_fraud():
    lost = {"title": "Black Rucksack", "description": "Lost near ticket counter", "brand": "", "color": "Black"}
    found = {
        "title": "Navy Backpack",
        "description": "Canvas bag with front pocket",
        "brand": "Wildcraft",
        "color": "Navy",
        "hidden_attribute": "Blue airline baggage tag with initials R.S.",
        "key_terms": "airline, baggage tag, r.s.",
    }
    qs = generate_zero_leakage_questions(lost, found, n=2)
    assert len(qs) >= 1
    q_text = qs[0]["question"].lower()
    assert "r.s" not in q_text
    assert "airline" not in q_text

    fraud = grade_verification_answer(qs[0]["question"], qs[0]["ground_truth"], "A standard blue ribbon", qs[0]["key_terms"])
    assert fraud["correct"] is False

    genuine = grade_verification_answer(qs[0]["question"], qs[0]["ground_truth"], "It has an airline baggage tag with my initials R.S.", qs[0]["key_terms"])
    assert genuine["correct"] is True


def test_end_to_end_agentic_recovery_flow():
    with TestClient(app) as client:
        # 1. Seed demo data
        seed_res = client.post("/api/demo/seed")
        assert seed_res.status_code == 200
        assert seed_res.json()["seeded"] is True

        # 2. Check Agent Activity feed logged autonomous decisions
        act_res = client.get("/api/agents/activity")
        assert act_res.status_code == 200
        decisions = act_res.json()
        agent_names = {d["agent_name"] for d in decisions}
        assert "ReportAnalysisAgent" in agent_names
        assert "MatchingAgent" in agent_names
        assert "NotificationAgent" in agent_names

        # 3. Login as Owner
        owner_login = client.post("/api/auth/demo-login/owner")
        assert owner_login.status_code == 200
        owner_headers = {"Authorization": f"Bearer {owner_login.json()['access_token']}"}

        # 4. List owner matches
        matches_res = client.get("/api/matches", headers=owner_headers)
        assert matches_res.status_code == 200
        matches = matches_res.json()
        assert len(matches) >= 1

        backpack_match = next(m for m in matches if "Backpack" in m["found_item"]["title"])
        match_id = backpack_match["id"]

        # 5. Start/get zero-leakage verification questions
        qs_res = client.post(f"/api/verification/matches/{match_id}/start", headers=owner_headers)
        assert qs_res.status_code == 200
        questions = qs_res.json()
        assert len(questions) >= 1

        # 6. Answer genuinely
        ans_res = client.post(
            f"/api/verification/matches/{match_id}/answer",
            headers=owner_headers,
            json={"question_id": questions[0]["id"], "answer": "It has my airline baggage tag with initials R.S."},
        )
        assert ans_res.status_code == 200
        assert ans_res.json()["correct"] is True
        assert ans_res.json()["all_passed"] is True
        assert ans_res.json()["match_status"] == "verified"

        # 7. Messaging unlocked
        msg_res = client.post(
            f"/api/recovery/matches/{match_id}/messages",
            headers=owner_headers,
            json={"content": "Thank you! Can I pick this up at the Main Gate desk?"},
        )
        assert msg_res.status_code == 200

        # 8. Finder schedules handover
        finder_login = client.post("/api/auth/demo-login/finder")
        finder_headers = {"Authorization": f"Bearer {finder_login.json()['access_token']}"}

        ho_start = client.post(
            "/api/recovery/handover/start",
            headers=finder_headers,
            json={
                "match_id": match_id,
                "item_id": backpack_match["found_item_id"],
                "handover_location": "Security Desk - Main Gate",
            },
        )
        assert ho_start.status_code == 200
        handover_id = ho_start.json()["id"]

        # 9. Only owner (claimant) can fetch OTP
        otp_forbidden = client.get(f"/api/recovery/handover/{handover_id}/otp", headers=finder_headers)
        assert otp_forbidden.status_code == 403

        otp_res = client.get(f"/api/recovery/handover/{handover_id}/otp", headers=owner_headers)
        assert otp_res.status_code == 200
        otp_code = otp_res.json()["otp"]
        assert len(otp_code) == 6

        # 10. Finder verifies OTP -> item returned + cryptographic audit receipt
        ho_verify = client.post(
            f"/api/recovery/handover/{handover_id}/verify",
            headers=finder_headers,
            json={"otp": otp_code},
        )
        assert ho_verify.status_code == 200
        assert ho_verify.json()["status"] == "completed"
        assert ho_verify.json()["audit_receipt_hash"] is not None

        # 11. Natural-language AI chat search for wallet
        chat_res = client.post(
            "/api/chat/query",
            headers=owner_headers,
            json={"query": "I lost my brown leather wallet near the canteen", "report_type": "found"},
        )
        assert chat_res.status_code == 200
        assert len(chat_res.json()["results"]) >= 1
        wallet_item_id = chat_res.json()["results"][0]["item"]["id"]

        # 12. Direct Claim without prior lost report (Zeteo-style) + approve
        claim_res = client.post(
            "/api/claims",
            headers=owner_headers,
            json={"target_item_id": wallet_item_id, "message": "Has my metro card ending in 4829"},
        )
        assert claim_res.status_code == 200
        claim_id = claim_res.json()["id"]

        approve_res = client.post(f"/api/claims/{claim_id}/approve", headers=finder_headers)
        assert approve_res.status_code == 200
        assert approve_res.json()["status"] == "approved"
