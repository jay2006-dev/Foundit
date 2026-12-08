from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ItemReport, Match, User
from app.routers.items import _to_public
from app.schemas import MatchOut
from app.security import get_current_user

router = APIRouter(prefix="/matches", tags=["matches"])


def _to_match_out(m: Match) -> MatchOut:
    return MatchOut(
        id=m.id,
        lost_item_id=m.lost_item_id,
        found_item_id=m.found_item_id,
        confidence_score=m.confidence_score,
        visual_score=m.visual_score,
        text_score=m.text_score,
        location_score=m.location_score,
        time_score=m.time_score,
        attribute_score=m.attribute_score,
        keyword_score=m.keyword_score,
        weights_used=m.weights_used,
        match_reasons=m.match_reasons,
        driver_explanation=m.driver_explanation,
        tier=m.tier,
        status=m.status,
        created_at=m.created_at,
        lost_item=_to_public(m.lost_item) if m.lost_item else None,
        found_item=_to_public(m.found_item) if m.found_item else None,
    )


@router.get("", response_model=List[MatchOut])
def list_matches(
    all_matches: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if all_matches and current_user.role == "admin":
        matches = db.query(Match).order_by(Match.confidence_score.desc(), Match.created_at.desc()).limit(50).all()
        return [_to_match_out(m) for m in matches]

    my_item_ids = [
        row[0]
        for row in db.query(ItemReport.id).filter(ItemReport.user_id == current_user.id).all()
    ]
    if not my_item_ids:
        return []

    matches = (
        db.query(Match)
        .filter(
            or_(
                Match.lost_item_id.in_(my_item_ids),
                Match.found_item_id.in_(my_item_ids),
            )
        )
        .order_by(Match.confidence_score.desc(), Match.created_at.desc())
        .all()
    )
    return [_to_match_out(m) for m in matches]


@router.get("/{match_id}", response_model=MatchOut)
def get_match(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = db.query(Match).filter(Match.id == match_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    participant_ids = {
        m.lost_item.user_id if m.lost_item else None,
        m.found_item.user_id if m.found_item else None,
    }
    if current_user.role != "admin" and current_user.id not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized to view this match")
    return _to_match_out(m)
