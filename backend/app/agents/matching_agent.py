from typing import Any, Dict, List

from app.agents.base import Agent
from app.config import settings
from app.models import ItemReport, Match
from app.services.matching_engine import compute_match


class MatchingAgent(Agent):
    name = "MatchingAgent"

    def evaluate_candidates(
        self,
        trace_id: str,
        new_item: ItemReport,
        candidates: List[ItemReport],
    ) -> List[Dict[str, Any]]:
        decisions: List[Dict[str, Any]] = []

        for other in candidates:
            if other.user_id == new_item.user_id:
                continue

            lost_item = new_item if new_item.report_type == "lost" else other
            found_item = other if new_item.report_type == "lost" else new_item

            result = compute_match(
                lost={
                    "title": lost_item.title,
                    "description": lost_item.description,
                    "category": lost_item.category,
                    "color": lost_item.color,
                    "brand": lost_item.brand,
                    "material": lost_item.material,
                    "location": lost_item.location,
                    "latitude": lost_item.latitude,
                    "longitude": lost_item.longitude,
                    "incident_at": lost_item.incident_at or lost_item.created_at,
                    "text_embedding": lost_item.text_embedding,
                    "image_embedding": lost_item.image_embedding,
                },
                found={
                    "title": found_item.title,
                    "description": found_item.description,
                    "category": found_item.category,
                    "color": found_item.color,
                    "brand": found_item.brand,
                    "material": found_item.material,
                    "location": found_item.location,
                    "latitude": found_item.latitude,
                    "longitude": found_item.longitude,
                    "incident_at": found_item.incident_at or found_item.created_at,
                    "text_embedding": found_item.text_embedding,
                    "image_embedding": found_item.image_embedding,
                },
            )

            score = result["confidence_score"]
            if score < settings.match_min_score:
                continue

            if score >= settings.auto_verify_threshold:
                tier = "auto_verify"
                reasoning = (
                    f"Confidence {score:.2f} >= {settings.auto_verify_threshold:.2f} auto-verify threshold. "
                    f"{result['driver_explanation']} Initiating zero-leakage ownership verification automatically."
                )
            else:
                tier = "candidate"
                reasoning = (
                    f"Confidence {score:.2f} clears {settings.match_min_score:.2f} floor (below auto-verify). "
                    f"{result['driver_explanation']} Surfaced for user review."
                )

            existing = (
                self.db.query(Match)
                .filter(
                    Match.lost_item_id == lost_item.id,
                    Match.found_item_id == found_item.id,
                )
                .first()
            )
            if existing:
                existing.confidence_score = score
                existing.visual_score = result["visual_score"]
                existing.text_score = result["text_score"]
                existing.location_score = result["location_score"]
                existing.time_score = result["time_score"]
                existing.attribute_score = result["attribute_score"]
                existing.keyword_score = result["keyword_score"]
                existing.weights_used = result["weights_used"]
                existing.match_reasons = result["match_reasons"]
                existing.driver_explanation = result["driver_explanation"]
                existing.tier = tier
                match_row = existing
            else:
                match_row = Match(
                    lost_item_id=lost_item.id,
                    found_item_id=found_item.id,
                    confidence_score=score,
                    visual_score=result["visual_score"],
                    text_score=result["text_score"],
                    location_score=result["location_score"],
                    time_score=result["time_score"],
                    attribute_score=result["attribute_score"],
                    keyword_score=result["keyword_score"],
                    weights_used=result["weights_used"],
                    match_reasons=result["match_reasons"],
                    driver_explanation=result["driver_explanation"],
                    tier=tier,
                    status="pending",
                )
                self.db.add(match_row)
                self.db.flush()

            self.log_decision(
                trace_id=trace_id,
                decision=tier,
                reasoning=reasoning,
                subject_type="match",
                subject_id=match_row.id,
                confidence=score,
                extra={
                    "weights_used": result["weights_used"],
                    "reasons": result["match_reasons"],
                    "keyword_baseline": result["keyword_score"],
                },
            )
            decisions.append({"match": match_row, "tier": tier, "score": score})

        self.db.flush()
        decisions.sort(key=lambda d: d["score"], reverse=True)
        return decisions
