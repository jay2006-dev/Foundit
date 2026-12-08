import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agents.notification_agent import NotificationAgent
from app.agents.verification_agent import VerificationAgent
from app.database import get_db
from app.models import (
    Claim,
    ItemReport,
    Match,
    User,
    VerificationAttempt,
    VerificationQuestion,
)
from app.schemas import (
    ClaimOut,
    DirectClaimCreate,
    VerificationAnswerIn,
    VerificationAnswerOut,
    VerificationQuestionOut,
)
from app.security import get_current_user, rate_limiter

router = APIRouter(tags=["verification"])


def _claim_to_out(claim: Claim, claimant_name: str | None = None) -> ClaimOut:
    """Serialize an ORM Claim record into a ClaimOut response schema."""
    return ClaimOut(
        id=claim.id,
        target_item_id=claim.target_item_id,
        claimant_id=claim.claimant_id,
        claimant_name=claimant_name if claimant_name is not None else (claim.claimant.full_name if claim.claimant else None),
        claimant_item_id=claim.claimant_item_id,
        message=claim.message,
        proof_image_path=claim.proof_image_path,
        status=claim.status,
        created_at=claim.created_at,
    )


def _assert_match_access(match_id: int, current_user: User, db: Session) -> Match:
    """Verify the requesting user participates in the match or holds admin privileges."""
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    lost_item = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
    found_item = db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
    participant_ids = {lost_item.user_id if lost_item else None, found_item.user_id if found_item else None}
    if current_user.role != "admin" and current_user.id not in participant_ids:
        raise HTTPException(status_code=403, detail="Not a participant in this match")
    return match


@router.post("/verification/matches/{match_id}/start", response_model=List[VerificationQuestionOut])
def start_match_verification(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = _assert_match_access(match_id, current_user, db)
    rate_limiter.check("verify_answer", f"{current_user.id}:{match_id}", max_attempts=10, window_seconds=300)

    lost_item = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
    found_item = db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
    if not found_item:
        raise HTTPException(status_code=404, detail="Found item missing")

    if current_user.role != "admin" and current_user.id not in (
        lost_item.user_id if lost_item else None,
        found_item.user_id,
    ):
        raise HTTPException(status_code=403, detail="Not a participant in this match")

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    verifier = VerificationAgent(db)
    verifier.start(trace_id=trace_id, match=match, lost_item=lost_item, found_item=found_item)
    db.commit()

    return get_match_questions(match_id=match_id, current_user=current_user, db=db)


@router.get("/verification/matches/{match_id}", response_model=List[VerificationQuestionOut])
def get_match_questions(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _assert_match_access(match_id, current_user, db)
    questions = (
        db.query(VerificationQuestion)
        .filter(VerificationQuestion.match_id == match_id)
        .all()
    )
    out: List[VerificationQuestionOut] = []
    for q in questions:
        latest = (
            db.query(VerificationAttempt)
            .filter(VerificationAttempt.question_id == q.id)
            .order_by(VerificationAttempt.attempted_at.desc(), VerificationAttempt.id.desc())
            .first()
        )
        out.append(
            VerificationQuestionOut(
                id=q.id,
                question=q.question,
                answered=latest is not None,
                passed=latest.is_correct if latest else None,
                latest_feedback=latest.explanation if latest else None,
            )
        )
    return out


@router.post("/verification/matches/{match_id}/answer", response_model=VerificationAnswerOut)
def answer_verification_question(
    match_id: int,
    payload: VerificationAnswerIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = _assert_match_access(match_id, current_user, db)
    rate_limiter.check("verify_answer", f"{current_user.id}:{match_id}", max_attempts=10, window_seconds=300)

    question = (
        db.query(VerificationQuestion)
        .filter(
            VerificationQuestion.id == payload.question_id,
            VerificationQuestion.match_id == match_id,
        )
        .first()
    )
    if not question:
        raise HTTPException(status_code=404, detail="Verification question not found")

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    verifier = VerificationAgent(db)
    result = verifier.submit_answer(
        trace_id=trace_id,
        match=match,
        question=question,
        claimant_id=current_user.id,
        answer=payload.answer,
    )

    notifier = NotificationAgent(db)
    lost_item = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
    found_item = db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()

    if result["decision"] == "connect":
        if lost_item:
            notifier.notify_event(
                trace_id=trace_id,
                user_id=lost_item.user_id,
                event_type="VERIFICATION_PASSED",
                title="Ownership Verified!",
                message=f"Ownership confirmed for '{found_item.title if found_item else lost_item.title}'. Chat & handover scheduling unlocked.",
                urgency="high",
                match_id=match.id,
            )
        if found_item:
            notifier.notify_event(
                trace_id=trace_id,
                user_id=found_item.user_id,
                event_type="VERIFICATION_PASSED",
                title="Owner Verified — Ready for Handover",
                message=f"Claimant passed zero-leakage verification for '{found_item.title}'. Schedule a handover & OTP.",
                urgency="high",
                match_id=match.id,
            )
    elif result["decision"] == "reject" and found_item:
        notifier.notify_event(
            trace_id=trace_id,
            user_id=found_item.user_id,
            event_type="VERIFICATION_FAILED",
            title="Claim Flagged as Unverified",
            message=f"A claimant failed ownership verification for '{found_item.title}'.",
            urgency="normal",
            match_id=match.id,
        )

    db.commit()
    return VerificationAnswerOut(**result)


# ---- Direct Item Claims (Zeteo-style: claim even without prior lost report) ----

@router.post("/claims", response_model=ClaimOut)
def create_direct_claim(
    payload: DirectClaimCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = db.query(ItemReport).filter(ItemReport.id == payload.target_item_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Target item not found")
    if target.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot claim your own reported item")

    existing = (
        db.query(Claim)
        .filter(
            Claim.target_item_id == payload.target_item_id,
            Claim.claimant_id == current_user.id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="You have already submitted a claim for this item")

    claim = Claim(
        target_item_id=payload.target_item_id,
        claimant_id=current_user.id,
        claimant_item_id=payload.claimant_item_id,
        message=payload.message.strip(),
        status="pending",
    )
    db.add(claim)
    db.flush()

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    notifier = NotificationAgent(db)
    notifier.notify_event(
        trace_id=trace_id,
        user_id=target.user_id,
        event_type="NEW_CLAIM",
        title="New Direct Item Claim",
        message=f"{current_user.full_name} submitted an ownership claim for '{target.title}'.",
        urgency="high",
        item_id=target.id,
    )
    db.commit()
    db.refresh(claim)

    return _claim_to_out(claim, claimant_name=current_user.full_name)


@router.get("/claims/item/{item_id}", response_model=List[ClaimOut])
def list_item_claims(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(ItemReport).filter(ItemReport.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    q = db.query(Claim).filter(Claim.target_item_id == item_id)
    if current_user.role != "admin" and item.user_id != current_user.id:
        q = q.filter(Claim.claimant_id == current_user.id)

    claims = q.order_by(Claim.created_at.desc()).all()
    return [_claim_to_out(c) for c in claims]


@router.post("/claims/{claim_id}/approve", response_model=ClaimOut)
def approve_claim(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    target = db.query(ItemReport).filter(ItemReport.id == claim.target_item_id).first()
    if current_user.role != "admin" and target.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the item reporter can approve claims")

    claim.status = "approved"
    target.status = "claimed"

    # Reject competing pending claims on the same item
    competing = (
        db.query(Claim)
        .filter(
            Claim.target_item_id == target.id,
            Claim.id != claim.id,
            Claim.status == "pending",
        )
        .all()
    )
    for other in competing:
        other.status = "rejected"

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    notifier = NotificationAgent(db)
    notifier.notify_event(
        trace_id=trace_id,
        user_id=claim.claimant_id,
        event_type="CLAIM_APPROVED",
        title="Claim Approved!",
        message=f"Your claim for '{target.title}' was approved. Handover scheduling is now available.",
        urgency="high",
        item_id=target.id,
    )
    db.commit()
    db.refresh(claim)
    return _claim_to_out(claim)


@router.post("/claims/{claim_id}/reject", response_model=ClaimOut)
def reject_claim(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    target = db.query(ItemReport).filter(ItemReport.id == claim.target_item_id).first()
    if current_user.role != "admin" and target.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the item reporter can reject claims")

    claim.status = "rejected"
    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    NotificationAgent(db).notify_event(
        trace_id=trace_id,
        user_id=claim.claimant_id,
        event_type="CLAIM_REJECTED",
        title="Claim Rejected",
        message=f"Your claim for '{target.title}' was not approved by the reporter.",
        urgency="normal",
        item_id=target.id,
    )
    db.commit()
    db.refresh(claim)
    return _claim_to_out(claim)
