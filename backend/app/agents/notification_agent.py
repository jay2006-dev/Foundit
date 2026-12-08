from typing import Optional

from app.agents.base import Agent
from app.models import Notification
from app.services.llm_client import generate_text

DRAFT_PROMPT = (
    "Write ONE short, clear notification sentence (under 22 words) for a Lost & Found user. "
    "Be concrete and helpful, no emojis or filler."
)


class NotificationAgent(Agent):
    name = "NotificationAgent"

    def notify_match(
        self,
        trace_id: str,
        user_id: int,
        item_title: str,
        score: float,
        tier: str,
        match_id: int,
        item_id: int,
    ) -> Notification:
        if tier == "auto_verify":
            urgency = "high"
            title = "High-Confidence Match Found"
            fallback = (
                f"Strong {int(score * 100)}% match found for '{item_title}'. "
                "Ownership verification questions are ready."
            )
        else:
            urgency = "normal"
            title = "Potential Item Match"
            fallback = (
                f"Potential {int(score * 100)}% match detected for '{item_title}'. "
                "Review match signals and verify ownership."
            )

        drafted = generate_text(DRAFT_PROMPT, fallback)
        message = drafted if drafted and len(drafted) <= 200 else fallback

        self.log_decision(
            trace_id=trace_id,
            decision=f"notify_{urgency}_priority",
            reasoning=f"Tier '{tier}' at {score:.2f} confidence triggered {urgency}-urgency alert for user #{user_id}.",
            subject_type="match",
            subject_id=match_id,
            confidence=score,
        )

        note = Notification(
            user_id=user_id,
            type="MATCH_DETECTED",
            title=title,
            message=message,
            urgency=urgency,
            match_id=match_id,
            item_id=item_id,
        )
        self.db.add(note)
        self.db.flush()
        return note

    def notify_event(
        self,
        trace_id: str,
        user_id: int,
        event_type: str,
        title: str,
        message: str,
        urgency: str = "normal",
        match_id: Optional[int] = None,
        item_id: Optional[int] = None,
    ) -> Notification:
        self.log_decision(
            trace_id=trace_id,
            decision=f"notify_{event_type.lower()}",
            reasoning=f"Dispatched {urgency}-priority '{event_type}' notification to user #{user_id}.",
            subject_type="match" if match_id else "item",
            subject_id=match_id or item_id,
        )
        note = Notification(
            user_id=user_id,
            type=event_type,
            title=title,
            message=message,
            urgency=urgency,
            match_id=match_id,
            item_id=item_id,
        )
        self.db.add(note)
        self.db.flush()
        return note
