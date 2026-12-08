import math
import re
from datetime import datetime
from typing import Any, Dict, Optional

from rapidfuzz import fuzz

from app.services.embeddings import cosine_similarity, _local_semantic_text_embedding, build_item_text

BASE_WEIGHTS = {
    "visual": 0.35,
    "text": 0.30,
    "location": 0.15,
    "time": 0.10,
    "attributes": 0.10,
}

COLOR_ALIASES = {
    "black": {"black", "dark", "jet black", "charcoal"},
    "white": {"white", "cream", "ivory", "off-white"},
    "blue": {"blue", "navy", "sky blue", "teal", "cobalt", "dark blue"},
    "red": {"red", "maroon", "crimson", "burgundy"},
    "green": {"green", "olive", "mint", "forest"},
    "grey": {"grey", "gray", "silver", "metallic"},
    "brown": {"brown", "tan", "beige", "leather", "camel"},
    "yellow": {"yellow", "gold", "amber"},
}

ZONES = {
    "library": ["library", "reading room", "study hall", "central library", "archive"],
    "cafeteria": ["cafeteria", "canteen", "food court", "coffee", "mess", "dining"],
    "academic": ["block", "lab", "lecture", "classroom", "auditorium", "ramanujan", "aryabhatta", "hall"],
    "transit": ["platform", "station", "concourse", "coach", "ticket counter", "bus stop", "metro"],
    "gate_parking": ["main gate", "gate", "parking", "entry", "exit", "security desk", "reception"],
    "sports_hostel": ["gym", "ground", "hostel", "dorm", "court", "stadium"],
}

ADJACENT_ZONES = {
    ("library", "academic"): 0.75,
    ("academic", "library"): 0.75,
    ("academic", "cafeteria"): 0.70,
    ("cafeteria", "academic"): 0.70,
    ("gate_parking", "transit"): 0.80,
    ("transit", "gate_parking"): 0.80,
    ("transit", "cafeteria"): 0.75,
    ("cafeteria", "transit"): 0.75,
    ("library", "cafeteria"): 0.65,
    ("cafeteria", "library"): 0.65,
}


def compute_keyword_match_score(desc_a: str, desc_b: str) -> float:
    stopwords = {
        "with", "and", "or", "in", "on", "at", "to", "for", "a", "an", "the", "of",
        "by", "is", "it", "near", "side", "small", "lost", "found", "item",
    }
    words_a = {w.lower() for w in re.findall(r"\w+", desc_a or "") if len(w) > 2 and w.lower() not in stopwords}
    words_b = {w.lower() for w in re.findall(r"\w+", desc_b or "") if len(w) > 2 and w.lower() not in stopwords}
    if not words_a or not words_b:
        return 0.0
    overlap = words_a.intersection(words_b)
    return round(len(overlap) / max(len(words_a), len(words_b)), 4)


def _haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlam / 2) ** 2
    return 2.0 * earth_r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_location_similarity(
    loc1: Optional[str],
    loc2: Optional[str],
    lat1: Optional[float] = None,
    lon1: Optional[float] = None,
    lat2: Optional[float] = None,
    lon2: Optional[float] = None,
) -> Optional[float]:
    if None not in (lat1, lon1, lat2, lon2):
        dist = _haversine_meters(float(lat1), float(lon1), float(lat2), float(lon2))
        if dist <= 150:
            return 1.0
        if dist <= 500:
            return 0.90
        if dist <= 2000:
            return 0.75
        if dist <= 10000:
            return 0.50
        return 0.20

    l1 = (loc1 or "").strip().lower()
    l2 = (loc2 or "").strip().lower()
    if not l1 or not l2:
        return None
    if l1 == l2:
        return 1.0

    z1 = z2 = None
    for zone_name, kws in ZONES.items():
        if any(kw in l1 for kw in kws):
            z1 = zone_name
        if any(kw in l2 for kw in kws):
            z2 = zone_name

    if z1 and z2:
        if z1 == z2:
            return 0.88
        if (z1, z2) in ADJACENT_ZONES:
            return ADJACENT_ZONES[(z1, z2)]

    token_sim = fuzz.token_set_ratio(l1, l2) / 100.0
    return round(max(0.25, token_sim * 0.85), 4) if token_sim >= 0.4 else 0.25


def compute_time_similarity(dt1: Optional[datetime], dt2: Optional[datetime]) -> Optional[float]:
    if not dt1 or not dt2:
        return None
    days = abs((dt1 - dt2).total_seconds()) / 86400.0
    if days > 30:
        return 0.0
    # Smooth hybrid decay combining TRACE 14-day window + Zeteo exponential decay
    linear_part = max(0.0, 1.0 - (days / 14.0))
    exp_part = math.exp(-0.08 * days)
    return round(0.5 * linear_part + 0.5 * exp_part, 4)


def _color_similarity(c1: Optional[str], c2: Optional[str]) -> Optional[float]:
    if not c1 or not c2:
        return None
    a, b = c1.strip().lower(), c2.strip().lower()
    if a == b:
        return 1.0
    for group in COLOR_ALIASES.values():
        if a in group and b in group:
            return 0.85
    return 0.0


def compute_attribute_similarity(lost: dict, found: dict) -> Optional[float]:
    scores = []
    if lost.get("category") and found.get("category"):
        scores.append(1.0 if lost["category"].strip().lower() == found["category"].strip().lower() else 0.0)
    color_sim = _color_similarity(lost.get("color"), found.get("color"))
    if color_sim is not None:
        scores.append(color_sim)
    if lost.get("brand") and found.get("brand"):
        scores.append(fuzz.ratio(lost["brand"].lower(), found["brand"].lower()) / 100.0)
    if lost.get("material") and found.get("material"):
        scores.append(1.0 if lost["material"].strip().lower() == found["material"].strip().lower() else 0.2)
    if not scores:
        return None
    return round(sum(scores) / len(scores), 4)


def generate_plain_language_driver(
    visual: Optional[float],
    text: Optional[float],
    location: Optional[float],
    time: Optional[float],
    attributes: Optional[float],
) -> str:
    if visual is not None and visual >= 0.72 and (text is None or visual >= text):
        if text is not None and text < 0.55:
            return "Matched primarily on visual photo similarity, despite different wording."
        return "Matched on strong visual appearance and description alignment."
    if attributes is not None and attributes >= 0.85 and (text or 0.0) >= 0.60:
        return "Matched on matching category/brand/color and semantic description."
    if location is not None and time is not None and (location + time) / 2.0 >= 0.80 and (text or 0.0) < 0.65:
        return "Matched primarily on where and when the item was reported."
    if text is not None and text >= 0.60:
        return "Matched primarily on semantic description similarity."
    return "Potential candidate match across combined metadata signals."


def compute_match(lost: dict, found: dict) -> Dict[str, Any]:
    # 1. Text semantic similarity (with local fallback if embedding lengths differ)
    text_score = cosine_similarity(lost.get("text_embedding"), found.get("text_embedding"))
    if text_score is None:
        v1 = _local_semantic_text_embedding(build_item_text(lost))
        v2 = _local_semantic_text_embedding(build_item_text(found))
        text_score = cosine_similarity(v1, v2)

    # 2. Visual similarity (evaluated ONLY when both have images)
    visual_score = cosine_similarity(lost.get("image_embedding"), found.get("image_embedding"))

    # 3. Location, time, and structured attributes
    location_score = compute_location_similarity(
        lost.get("location"),
        found.get("location"),
        lat1=lost.get("latitude"),
        lon1=lost.get("longitude"),
        lat2=found.get("latitude"),
        lon2=found.get("longitude"),
    )
    time_score = compute_time_similarity(lost.get("incident_at"), found.get("incident_at"))
    attribute_score = compute_attribute_similarity(lost, found)
    keyword_score = compute_keyword_match_score(
        f"{lost.get('title', '')} {lost.get('description', '')}",
        f"{found.get('title', '')} {found.get('description', '')}",
    )

    signals = {
        "visual": visual_score,
        "text": text_score,
        "location": location_score,
        "time": time_score,
        "attributes": attribute_score,
    }

    # Dynamic Weight Renormalization (Zeteo + TRACE)
    available_weight = sum(BASE_WEIGHTS[k] for k, val in signals.items() if val is not None)
    if available_weight == 0:
        return {
            "confidence_score": 0.0,
            "visual_score": None,
            "text_score": None,
            "location_score": None,
            "time_score": None,
            "attribute_score": None,
            "keyword_score": keyword_score,
            "weights_used": {},
            "match_reasons": {k: "not_available" for k in signals},
            "driver_explanation": "Insufficient signals to evaluate match.",
        }

    fused = 0.0
    weights_used: Dict[str, float] = {}
    reasons: Dict[str, Any] = {}

    for key, val in signals.items():
        if val is None:
            reasons[key] = "not_available"
            continue
        norm_w = BASE_WEIGHTS[key] / available_weight
        weights_used[key] = round(norm_w, 4)
        fused += norm_w * val

        if key == "visual":
            reasons[key] = "high" if val >= 0.75 else ("medium" if val >= 0.55 else "low")
        elif key == "text":
            reasons[key] = "high" if val >= 0.68 else ("medium" if val >= 0.45 else "low")
        elif key == "location":
            reasons[key] = "same" if val >= 0.88 else ("nearby" if val >= 0.65 else "different")
        elif key == "time":
            reasons[key] = "same_day" if val >= 0.90 else ("recent" if val >= 0.55 else "far")
        elif key == "attributes":
            reasons[key] = "match" if val >= 0.75 else ("partial" if val >= 0.40 else "different")

    driver = generate_plain_language_driver(
        visual=visual_score,
        text=text_score,
        location=location_score,
        time=time_score,
        attributes=attribute_score,
    )

    return {
        "confidence_score": round(max(0.0, min(1.0, fused)), 4),
        "visual_score": visual_score,
        "text_score": text_score,
        "location_score": location_score,
        "time_score": time_score,
        "attribute_score": attribute_score,
        "keyword_score": keyword_score,
        "weights_used": weights_used,
        "match_reasons": reasons,
        "driver_explanation": driver,
    }
