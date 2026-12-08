import uuid
from datetime import timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agents.base import Agent
from app.agents.notification_agent import NotificationAgent
from app.database import get_db
from app.models import Claim, Handover, ItemReport, Match, Message, User
from app.schemas import (
    HandoverOut,
    HandoverStartIn,
    HandoverVerifyIn,
    MessageCreate,
    MessageOut,
)
from app.security import (
    generate_audit_receipt,
    generate_otp_and_hash,
    get_current_user,
    rate_limiter,
    utc_now,
    verify_otp_hash,
)

router = APIRouter(prefix="/recovery", tags=["recovery"])


def _assert_match_participant(match: Match, user: User, db: Session):
    """Ensure only match participants or admins can read or post recovery messages."""
    lost = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
    found = db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
    allowed = {lost.user_id if lost else None, found.user_id if found else None}
    if user.role != "admin" and user.id not in allowed:
        raise HTTPException(status_code=403, detail="Not authorized for this match")
    return lost, found


@router.get("/matches/{match_id}/messages", response_model=List[MessageOut])
def get_match_messages(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    _assert_match_participant(match, current_user, db)

    msgs = (
        db.query(Message)
        .filter(Message.match_id == match_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    return [
        MessageOut(
            id=m.id,
            match_id=m.match_id,
            sender_id=m.sender_id,
            sender_name=m.sender.full_name if m.sender else "User",
            content=m.content,
            created_at=m.created_at,
        )
        for m in msgs
    ]


@router.post("/matches/{match_id}/messages", response_model=MessageOut)
def post_match_message(
    match_id: int,
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(Match).filter(Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    lost, found = _assert_match_participant(match, current_user, db)

    if match.status not in ("verified", "returned"):
        raise HTTPException(
            status_code=400,
            detail="Ownership verification must pass before unlocking direct messaging.",
        )

    msg = Message(
        match_id=match_id,
        sender_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(msg)
    db.flush()

    other_id = found.user_id if (lost and current_user.id == lost.user_id) else (lost.user_id if lost else None)
    if other_id:
        NotificationAgent(db).notify_event(
            trace_id=f"trc-{uuid.uuid4().hex[:10]}",
            user_id=other_id,
            event_type="NEW_MESSAGE",
            title="New Recovery Message",
            message=f"{current_user.full_name}: {payload.content.strip()[:80]}",
            urgency="normal",
            match_id=match.id,
        )

    db.commit()
    db.refresh(msg)
    return MessageOut(
        id=msg.id,
        match_id=msg.match_id,
        sender_id=msg.sender_id,
        sender_name=current_user.full_name,
        content=msg.content,
        created_at=msg.created_at,
    )


@router.post("/handover/start", response_model=HandoverOut)
def start_handover(
    payload: HandoverStartIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(ItemReport).filter(ItemReport.id == payload.item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    holder_id = item.user_id
    claimant_id: Optional[int] = None

    if payload.match_id:
        match = db.query(Match).filter(Match.id == payload.match_id).first()
        if not match:
            raise HTTPException(status_code=404, detail="Match not found")
        if match.status not in ("verified", "returned"):
            raise HTTPException(status_code=400, detail="Match must be verified before starting handover")
        lost = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
        found = db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
        holder_id = found.user_id if found else item.user_id
        claimant_id = lost.user_id if lost else None
        item = found or item
    elif payload.claim_id:
        claim = db.query(Claim).filter(Claim.id == payload.claim_id).first()
        if not claim or claim.status != "approved":
            raise HTTPException(status_code=400, detail="Claim must be approved before handover")
        claimant_id = claim.claimant_id

    if not claimant_id:
        raise HTTPException(status_code=400, detail="Could not resolve claimant for handover")
    if current_user.role != "admin" and current_user.id not in (holder_id, claimant_id):
        raise HTTPException(status_code=403, detail="Not authorized to start this handover")

    existing = (
        db.query(Handover)
        .filter(Handover.item_id == item.id, Handover.status == "scheduled")
        .first()
    )
    if existing:
        return HandoverOut.model_validate(existing, from_attributes=True)

    otp_code, otp_hash = generate_otp_and_hash()
    handover = Handover(
        match_id=payload.match_id,
        claim_id=payload.claim_id,
        item_id=item.id,
        holder_id=holder_id,
        claimant_id=claimant_id,
        handover_location=payload.handover_location.strip(),
        scheduled_at=payload.scheduled_at or (utc_now() + timedelta(hours=2)),
        otp_hash=otp_hash,
        otp_code_for_claimant=otp_code,
        otp_expires_at=utc_now() + timedelta(hours=48),
        status="scheduled",
    )
    db.add(handover)
    db.flush()

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    Agent(db).log_decision(
        trace_id=trace_id,
        decision="handover_scheduled_otp_issued",
        reasoning=f"Scheduled handover at '{handover.handover_location}' with SHA-256 6-digit OTP.",
        subject_type="handover",
        subject_id=handover.id,
    )
    NotificationAgent(db).notify_event(
        trace_id=trace_id,
        user_id=claimant_id,
        event_type="HANDOVER_STARTED",
        title="Handover Scheduled — OTP Ready",
        message=f"Handover for '{item.title}' scheduled at {handover.handover_location}. Share your 6-digit OTP at pickup.",
        urgency="high",
        match_id=payload.match_id,
        item_id=item.id,
    )

    db.commit()
    db.refresh(handover)
    return HandoverOut.model_validate(handover, from_attributes=True)


@router.get("/handover/match/{match_id}", response_model=Optional[HandoverOut])
def get_handover_for_match(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    h = (
        db.query(Handover)
        .filter(Handover.match_id == match_id)
        .order_by(Handover.created_at.desc())
        .first()
    )
    if not h:
        return None
    return HandoverOut.model_validate(h, from_attributes=True)


@router.get("/handover/item/{item_id}", response_model=Optional[HandoverOut])
def get_handover_for_item(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    h = (
        db.query(Handover)
        .filter(Handover.item_id == item_id)
        .order_by(Handover.created_at.desc())
        .first()
    )
    if not h:
        return None
    return HandoverOut.model_validate(h, from_attributes=True)


@router.get("/handover/{handover_id}/otp")
def get_claimant_otp(
    handover_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    h = db.query(Handover).filter(Handover.id == handover_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Handover not found")
    if current_user.role != "admin" and current_user.id != h.claimant_id:
        raise HTTPException(status_code=403, detail="Only the verified claimant can view the handover OTP")
    return {"handover_id": h.id, "otp": h.otp_code_for_claimant, "expires_at": h.otp_expires_at}


@router.post("/handover/{handover_id}/verify", response_model=HandoverOut)
def verify_handover_otp(
    handover_id: int,
    payload: HandoverVerifyIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    h = db.query(Handover).filter(Handover.id == handover_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Handover not found")
    if current_user.role != "admin" and current_user.id != h.holder_id:
        raise HTTPException(status_code=403, detail="Only the physical holder/finder can verify the handover OTP")
    if h.status == "completed":
        return HandoverOut.model_validate(h, from_attributes=True)
    rate_limiter.check("verify_otp", f"{current_user.id}:{handover_id}", max_attempts=5, window_seconds=900)
    if utc_now() > h.otp_expires_at:
        raise HTTPException(status_code=400, detail="Handover OTP has expired")
    if not verify_otp_hash(payload.otp, h.otp_hash):
        raise HTTPException(status_code=400, detail="Invalid 6-digit OTP code")

    now = utc_now()
    h.status = "completed"
    h.completed_at = now
    h.audit_receipt_hash = generate_audit_receipt(
        handover_id=h.id,
        item_id=h.item_id,
        holder_id=h.holder_id,
        claimant_id=h.claimant_id,
        completed_at=now,
    )

    item = db.query(ItemReport).filter(ItemReport.id == h.item_id).first()
    if item:
        item.status = "returned"

    if h.match_id:
        match = db.query(Match).filter(Match.id == h.match_id).first()
        if match:
            match.status = "returned"
            lost = db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
            if lost:
                lost.status = "returned"

    trace_id = f"trc-{uuid.uuid4().hex[:10]}"
    Agent(db).log_decision(
        trace_id=trace_id,
        decision="handover_completed_receipt_signed",
        reasoning=f"6-digit OTP verified at '{h.handover_location}'. Cryptographic receipt {h.audit_receipt_hash[:12]}... issued.",
        subject_type="handover",
        subject_id=h.id,
        confidence=1.0,
    )
    NotificationAgent(db).notify_event(
        trace_id=trace_id,
        user_id=h.claimant_id,
        event_type="HANDOVER_COMPLETED",
        title="Item Recovered!",
        message=f"Handover complete for '{item.title if item else 'your item'}'. Audit receipt issued.",
        urgency="high",
        match_id=h.match_id,
        item_id=h.item_id,
    )

    db.commit()
    db.refresh(h)
    return HandoverOut.model_validate(h, from_attributes=True)
