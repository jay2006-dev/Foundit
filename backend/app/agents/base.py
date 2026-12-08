from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from app.models import AgentDecision


class Agent:
    name: str = "Agent"

    def __init__(self, db: Session):
        self.db = db

    def log_decision(
        self,
        trace_id: str,
        decision: str,
        reasoning: str,
        subject_type: Optional[str] = None,
        subject_id: Optional[int] = None,
        confidence: Optional[float] = None,
        extra: Optional[Dict[str, Any]] = None,
    ) -> AgentDecision:
        record = AgentDecision(
            trace_id=trace_id,
            agent_name=self.name,
            subject_type=subject_type,
            subject_id=subject_id,
            decision=decision,
            reasoning=reasoning,
            confidence=confidence,
            extra=extra or {},
        )
        self.db.add(record)
        self.db.flush()
        return record
