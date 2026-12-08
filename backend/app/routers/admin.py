from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AdminAuditLog, ItemReport, Match, User
from app.routers.items import _to_public
from app.schemas import AdminAuditLogOut, AdminModerateIn, ItemPublicOut
from app.security import get_current_user

router = APIRouter(prefix="/admin", tags=["admin"])


_MODERATION_TRANSITIONS = {
    "flag": ("moderation_status", "flagged"),
    "restore": ("moderation_status", "active"),
    "remove": ("moderation_status", "removed"),
    "custody_receive": ("custody_status", "in_custody"),
    "custody_release": ("custody_status", "released"),
}


def _require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Enforce administrator privileges for moderation and custody routes."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role required",
        )
    return current_user


@router.get("/stats")
def get_admin_stats(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    """Return aggregate item, custody, match, and user metrics for the admin console."""
    items = db.query(ItemReport).all()
    return {
        "total_items": len(items),
        "lost_count": sum(1 for i in items if i.report_type == "lost"),
        "found_count": sum(1 for i in items if i.report_type == "found"),
        "returned_count": sum(1 for i in items if i.status == "returned"),
        "flagged_count": sum(1 for i in items if i.moderation_status == "flagged"),
        "removed_count": sum(1 for i in items if i.moderation_status == "removed"),
        "in_custody_count": sum(1 for i in items if i.custody_status == "in_custody"),
        "matches_count": db.query(Match).count(),
        "users_count": db.query(User).count(),
    }


@router.get("/items", response_model=List[ItemPublicOut])
def admin_list_items(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    items = db.query(ItemReport).order_by(ItemReport.created_at.desc()).limit(100).all()
    return [_to_public(it) for it in items]


@router.post("/items/{item_id}/moderate", response_model=ItemPublicOut)
def moderate_item(
    item_id: int,
    payload: AdminModerateIn,
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(ItemReport).filter(ItemReport.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    action = payload.action.strip().lower()
    transition = _MODERATION_TRANSITIONS.get(action)
    if not transition:
        raise HTTPException(status_code=400, detail="Unsupported moderation action")
    field_name, field_value = transition
    setattr(item, field_name, field_value)

    audit = AdminAuditLog(
        admin_id=admin.id,
        action=action,
        target_item_id=item.id,
        reason=(payload.reason or "").strip() or None,
    )
    db.add(audit)
    db.commit()
    db.refresh(item)
    return _to_public(item)


@router.get("/audit-logs", response_model=List[AdminAuditLogOut])
def get_admin_audit_logs(
    admin: User = Depends(_require_admin),
    db: Session = Depends(get_db),
):
    logs = db.query(AdminAuditLog).order_by(AdminAuditLog.created_at.desc(), AdminAuditLog.id.desc()).limit(50).all()
    return [
        AdminAuditLogOut(
            id=log.id,
            admin_id=log.admin_id,
            admin_name=log.admin.full_name if log.admin else "Admin",
            action=log.action,
            target_item_id=log.target_item_id,
            reason=log.reason,
            created_at=log.created_at,
        )
        for log in logs
    ]
