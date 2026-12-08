import io
import os
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from PIL import Image
from sqlalchemy.orm import Session

from app.agents import RecoveryWorkflowOrchestrator
from app.database import get_db
from app.models import ItemReport, StoredMedia, User
from app.schemas import ItemPublicOut
from app.security import get_current_user, get_optional_user, utc_now
from app.services.llm_client import analyze_image_bytes

router = APIRouter(tags=["items"])


def _compress_image_bytes(raw: bytes) -> tuple[bytes, str]:
    """Resize large uploads to <=640px JPEG so PostgreSQL media storage stays fast and compact."""
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    img.thumbnail((640, 640))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85, optimize=True)
    return buf.getvalue(), "image/jpeg"


def _to_public(item: ItemReport) -> ItemPublicOut:
    img_url = None
    if item.image_path:
        if item.image_path.startswith("/api/media/") or item.image_path.startswith("http"):
            img_url = item.image_path
        else:
            img_url = f"/uploads/{os.path.basename(item.image_path)}"

    return ItemPublicOut(
        id=item.id,
        user_id=item.user_id,
        reporter_name=item.user.full_name if item.user else None,
        report_type=item.report_type,
        title=item.title,
        description=item.description,
        category=item.category,
        color=item.color,
        brand=item.brand,
        material=item.material,
        location=item.location,
        latitude=item.latitude,
        longitude=item.longitude,
        incident_at=item.incident_at,
        image_path=img_url,
        completeness_score=item.completeness_score,
        status=item.status,
        moderation_status=item.moderation_status or "active",
        custody_status=item.custody_status or "none",
        has_hidden_attribute=bool(item.hidden_attribute and item.hidden_attribute.strip()),
        created_at=item.created_at,
    )


@router.get("/media/{media_id}")
def get_stored_media(media_id: int, db: Session = Depends(get_db)):
    media = db.query(StoredMedia).filter(StoredMedia.id == media_id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Media not found")
    return Response(
        content=media.data,
        media_type=media.content_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.post("/items/analyze-image")
async def analyze_uploaded_image(
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    content = await image.read()
    if len(content) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds 6MB limit")
    extracted = analyze_image_bytes(content, mime_type=image.content_type or "image/jpeg")
    if not extracted:
        return {
            "success": False,
            "message": "AI image extraction unavailable; please fill fields manually.",
            "data": {},
        }
    return {"success": True, "data": extracted}


@router.post("/items")
async def create_item_report(
    report_type: str = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    location: str = Form(...),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    category: Optional[str] = Form(None),
    color: Optional[str] = Form(None),
    brand: Optional[str] = Form(None),
    material: Optional[str] = Form(None),
    incident_at: Optional[str] = Form(None),
    hidden_attribute: Optional[str] = Form(None),
    key_terms: Optional[str] = Form(None),
    image: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rtype = report_type.strip().lower()
    if rtype not in ("lost", "found"):
        raise HTTPException(status_code=400, detail="report_type must be 'lost' or 'found'")

    image_bytes: Optional[bytes] = None
    image_mime = "image/jpeg"
    image_filename: Optional[str] = None

    if image and image.filename:
        ext = os.path.splitext(image.filename)[1].lower() or ".jpg"
        if ext not in (".jpg", ".jpeg", ".png", ".webp"):
            raise HTTPException(status_code=400, detail="Unsupported image format")
        content = await image.read()
        if len(content) > 6 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Image exceeds 6MB limit")
        try:
            image_bytes, image_mime = _compress_image_bytes(content)
        except Exception:
            image_bytes = content
            image_mime = image.content_type or "image/jpeg"
        image_filename = image.filename

    parsed_incident = None
    if incident_at:
        try:
            parsed_incident = datetime.fromisoformat(incident_at.replace("Z", "+00:00")).replace(tzinfo=None)
        except Exception:
            parsed_incident = utc_now()
    else:
        parsed_incident = utc_now()

    fields = {
        "report_type": rtype,
        "title": title.strip(),
        "description": description.strip(),
        "category": category.strip() if category else None,
        "color": color.strip() if color else None,
        "brand": brand.strip() if brand else None,
        "material": material.strip() if material else None,
        "location": location.strip(),
        "latitude": latitude,
        "longitude": longitude,
        "incident_at": parsed_incident,
        "hidden_attribute": hidden_attribute.strip() if (hidden_attribute and rtype == "found") else None,
        "key_terms": key_terms.strip() if (key_terms and rtype == "found") else None,
    }

    orchestrator = RecoveryWorkflowOrchestrator(db)
    result = orchestrator.process_new_report(
        user=current_user,
        fields=fields,
        image_bytes=image_bytes,
        image_mime=image_mime,
        image_filename=image_filename,
    )

    return {
        "trace_id": result["trace_id"],
        "item": _to_public(result["item"]),
        "suggestion": result["suggestion"],
        "matches_found": result["matches_found"],
        "auto_verified_matches": result["auto_verified_matches"],
    }


@router.get("/items", response_model=List[ItemPublicOut])
def list_items(
    report_type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    mine: bool = Query(False),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(ItemReport).filter(
        (ItemReport.moderation_status.is_(None)) | (ItemReport.moderation_status != "removed")
    )
    if report_type in ("lost", "found"):
        q = q.filter(ItemReport.report_type == report_type)
    if category:
        q = q.filter(ItemReport.category == category)
    if status:
        q = q.filter(ItemReport.status == status)
    if mine and current_user:
        q = q.filter(ItemReport.user_id == current_user.id)

    items = q.order_by(ItemReport.created_at.desc()).limit(100).all()
    if search:
        s = search.strip().lower()
        items = [
            it for it in items
            if s in it.title.lower()
            or s in it.description.lower()
            or s in it.location.lower()
            or (it.brand and s in it.brand.lower())
            or (it.color and s in it.color.lower())
        ]
    return [_to_public(it) for it in items]


@router.get("/items/{item_id}", response_model=ItemPublicOut)
def get_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(ItemReport).filter(ItemReport.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return _to_public(item)
