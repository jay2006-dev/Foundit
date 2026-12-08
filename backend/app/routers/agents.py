from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import AgentDecision, Notification, User
from app.schemas import AgentDecisionOut
from app.security import get_current_user, get_optional_user
from app.seed import seed_demo_data

router = APIRouter(tags=["agents"])


@router.get("/agents/activity", response_model=List[AgentDecisionOut])
def get_agent_activity(
    agent_name: Optional[str] = Query(None),
    trace_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(AgentDecision)
    if agent_name:
        q = q.filter(AgentDecision.agent_name == agent_name)
    if trace_id:
        q = q.filter(AgentDecision.trace_id == trace_id)
    return q.order_by(AgentDecision.created_at.desc(), AgentDecision.id.desc()).limit(limit).all()


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notes = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(40)
        .all()
    )
    return notes


@router.post("/notifications/{note_id}/read")
def mark_notification_read(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    note = (
        db.query(Notification)
        .filter(Notification.id == note_id, Notification.user_id == current_user.id)
        .first()
    )
    if note:
        note.is_read = True
        db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False,  # noqa: E712
    ).update({"is_read": True})
    db.commit()
    return {"ok": True}


@router.post("/demo/seed")
def trigger_demo_seed(
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if not settings.enable_demo_mode:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo seeding is disabled")
    summary = seed_demo_data(db)
    return summary
