from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ItemReport, User
from app.routers.items import _to_public
from app.schemas import ChatQueryIn
from app.security import get_optional_user
from app.services.embeddings import embed_text
from app.services.llm_client import generate_json, generate_text
from app.services.matching_engine import compute_match

router = APIRouter(prefix="/chat", tags=["chat"])

PARSE_PROMPT = """Extract search intent from a user's lost-and-found query.
Return ONLY valid JSON:
{
  "title": "item name or short summary",
  "category": "Electronics|Wallet / Money|ID / Cards|Keys|Bags|Water Bottles|Clothing / Accessories|Books / Stationery|Documents|Other or null",
  "color": "color or null",
  "brand": "brand or null",
  "location": "place or null"
}"""


@router.post("/query")
def chat_search(
    payload: ChatQueryIn,
    current_user: User = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query_text = payload.query.strip()
    parsed = generate_json(PARSE_PROMPT, query_text)
    if not isinstance(parsed, dict):
        parsed = {"title": query_text, "category": None, "color": None, "brand": None, "location": None}

    query_embedding = embed_text(query_text)
    target_type = "found" if payload.report_type not in ("lost", "found") else payload.report_type

    pool = (
        db.query(ItemReport)
        .filter(
            ItemReport.report_type == target_type,
            ItemReport.status.in_(["open", "matched"]),
        )
        .all()
    )

    ranked = []
    query_dict = {
        "title": parsed.get("title") or query_text,
        "description": query_text,
        "category": parsed.get("category"),
        "color": parsed.get("color"),
        "brand": parsed.get("brand"),
        "location": parsed.get("location") or query_text,
        "incident_at": datetime.utcnow(),
        "text_embedding": query_embedding,
        "image_embedding": None,
    }

    for candidate in pool:
        res = compute_match(
            lost=query_dict,
            found={
                "title": candidate.title,
                "description": candidate.description,
                "category": candidate.category,
                "color": candidate.color,
                "brand": candidate.brand,
                "material": candidate.material,
                "location": candidate.location,
                "incident_at": candidate.incident_at or candidate.created_at,
                "text_embedding": candidate.text_embedding,
                "image_embedding": candidate.image_embedding,
            },
        )
        if res["confidence_score"] >= 0.35:
            ranked.append({
                "item": _to_public(candidate),
                "confidence_score": res["confidence_score"],
                "driver_explanation": res["driver_explanation"],
                "match_reasons": res["match_reasons"],
            })

    ranked.sort(key=lambda r: r["confidence_score"], reverse=True)
    top = ranked[:5]

    if top:
        summary_prompt = "Summarize these top Lost & Found search matches in 1-2 friendly sentences using only the facts."
        top_brief = [{"title": r["item"].title, "location": r["item"].location, "score": r["confidence_score"]} for r in top]
        reply = generate_text(summary_prompt, f"Query: {query_text}\nMatches: {top_brief}")
        if not reply:
            reply = f"Found {len(top)} candidate {target_type} item(s). Top match: '{top[0]['item'].title}' at {top[0]['item'].location} ({int(top[0]['confidence_score']*100)}% confidence)."
    else:
        reply = f"No strong {target_type} matches found yet for '{query_text}'. Try submitting a full report so our agents monitor incoming items automatically."

    return {
        "reply": reply,
        "extracted_filters": parsed,
        "results": top,
    }
