import os
from typing import Any, Dict, Optional

from app.agents.base import Agent
from app.services.embeddings import build_item_text, embed_image, embed_image_bytes, embed_text
from app.services.llm_client import analyze_image_bytes, generate_json

CATEGORY_PROMPT = """Infer the most likely Lost & Found category for this item.
Return ONLY JSON: {"category": "<one of Electronics, Wallet / Money, ID / Cards, Keys, Bags, Water Bottles, Clothing / Accessories, Books / Stationery, Documents, Other>"}"""


class ReportAnalysisAgent(Agent):
    name = "ReportAnalysisAgent"

    def _completeness_score(self, fields: Dict[str, Any], image_path: Optional[str]) -> float:
        score = 0.0
        desc = (fields.get("description") or "").strip()
        if len(desc) >= 20:
            score += 0.35
        elif len(desc) >= 8:
            score += 0.20
        if fields.get("category"):
            score += 0.15
        if fields.get("color"):
            score += 0.15
        if fields.get("brand"):
            score += 0.10
        if fields.get("location"):
            score += 0.10
        if image_path:
            score += 0.15
        return round(min(1.0, score), 2)

    def _infer_category_heuristic(self, title: str, description: str) -> str:
        text = f"{title} {description}".lower()
        mapping = {
            "Electronics": ["phone", "iphone", "laptop", "macbook", "airpods", "earbuds", "headphone", "watch", "charger", "calculator", "camera"],
            "Wallet / Money": ["wallet", "purse", "cash", "cardholder"],
            "ID / Cards": ["id card", "passport", "license", "badge", "credit card", "debit card", "student id"],
            "Keys": ["key", "keychain", "keyring", "fob"],
            "Bags": ["backpack", "rucksack", "bag", "suitcase", "luggage", "tote", "duffel"],
            "Water Bottles": ["bottle", "flask", "hydro", "thermos", "tumbler"],
            "Clothing / Accessories": ["jacket", "hoodie", "glasses", "sunglasses", "cap", "scarf", "umbrella"],
            "Books / Stationery": ["book", "notebook", "textbook", "pen", "binder"],
            "Documents": ["document", "folder", "certificate", "file"],
        }
        for cat, kws in mapping.items():
            if any(kw in text for kw in kws):
                return cat
        return "Other"

    def analyze(
        self,
        trace_id: str,
        fields: Dict[str, Any],
        image_path: Optional[str],
        subject_type: str,
        image_bytes: Optional[bytes] = None,
        image_mime: str = "image/jpeg",
    ) -> Dict[str, Any]:
        ai_extracted = None

        raw_bytes = image_bytes
        mime = image_mime
        if raw_bytes is None and image_path and os.path.exists(image_path):
            ext = os.path.splitext(image_path)[1].lower()
            mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
            with open(image_path, "rb") as f:
                raw_bytes = f.read()

        # Optional VLM enrichment if photo exists and metadata is sparse
        if raw_bytes and (not fields.get("color") or not fields.get("category")):
            try:
                ai_extracted = analyze_image_bytes(raw_bytes, mime_type=mime)
                if ai_extracted:
                    for key in ("category", "color", "brand", "material"):
                        if not fields.get(key) and ai_extracted.get(key):
                            fields[key] = ai_extracted[key]
                    self.log_decision(
                        trace_id=trace_id,
                        decision="vlm_enriched_attributes",
                        reasoning=f"Extracted visual attributes from photo (category={fields.get('category')}, color={fields.get('color')}, brand={fields.get('brand')}).",
                        subject_type=subject_type,
                        confidence=0.85,
                        extra=ai_extracted,
                    )
            except Exception:
                pass

        user_supplied_category = bool(fields.get("category"))
        # Autonomous category inference if blank
        category = fields.get("category")
        if not category:
            llm_cat = generate_json(
                CATEGORY_PROMPT,
                f"Title: {fields.get('title', '')}. Description: {fields.get('description', '')}",
            )
            if isinstance(llm_cat, dict) and llm_cat.get("category"):
                category = str(llm_cat["category"])
            else:
                category = self._infer_category_heuristic(
                    fields.get("title", ""),
                    fields.get("description", ""),
                )
            fields["category"] = category
            self.log_decision(
                trace_id=trace_id,
                decision="inferred_category",
                reasoning=f"Category was omitted; inferred '{category}' from item title and description.",
                subject_type=subject_type,
                confidence=0.75,
            )

        has_photo = bool(raw_bytes or image_path)
        completeness = self._completeness_score(
            {**fields, "category": fields.get("category") if user_supplied_category else None},
            "photo" if has_photo else None,
        )
        needs_more_info = completeness < 0.45
        suggestion = None

        if needs_more_info:
            suggestion = (
                "Low signal report: adding color, brand, or an item photo will improve matching accuracy."
            )
            self.log_decision(
                trace_id=trace_id,
                decision="flagged_low_signal",
                reasoning=f"Completeness score {completeness:.2f} is below 0.45 reliability floor; flagged for user enrichment.",
                subject_type=subject_type,
                confidence=completeness,
            )
        else:
            self.log_decision(
                trace_id=trace_id,
                decision="accepted_report",
                reasoning=f"Completeness score {completeness:.2f} provides strong multimodal search signal.",
                subject_type=subject_type,
                confidence=completeness,
            )

        normalized_text = build_item_text(fields)
        text_embedding = embed_text(normalized_text)
        image_embedding = embed_image_bytes(raw_bytes) if raw_bytes else (embed_image(image_path) if image_path else None)

        return {
            "category": category,
            "color": fields.get("color"),
            "brand": fields.get("brand"),
            "material": fields.get("material"),
            "completeness": completeness,
            "needs_more_info": needs_more_info,
            "suggestion": suggestion,
            "ai_extracted": ai_extracted,
            "text_embedding": text_embedding,
            "image_embedding": image_embedding,
        }
