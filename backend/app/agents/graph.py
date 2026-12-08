import uuid
from typing import Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, StateGraph
from sqlalchemy.orm import Session

from app.agents.matching_agent import MatchingAgent
from app.agents.notification_agent import NotificationAgent
from app.agents.report_analysis_agent import ReportAnalysisAgent
from app.agents.verification_agent import VerificationAgent
from app.models import ItemReport, StoredMedia, User


class RecoveryGraphState(TypedDict, total=False):
    trace_id: str
    user_id: int
    fields: Dict[str, Any]
    image_path: Optional[str]
    image_bytes: Optional[bytes]
    image_mime: str
    image_filename: Optional[str]
    analysis: Dict[str, Any]
    item_id: int
    match_decisions: List[Dict[str, Any]]
    auto_verified_ids: List[int]
    notifications_sent: int


class RecoveryWorkflowOrchestrator:
    """
    LangGraph-backed multi-agent orchestrator connecting:
    ReportAnalysisAgent -> MatchingAgent -> (conditional) VerificationAgent -> NotificationAgent
    """

    def __init__(self, db: Session):
        self.db = db
        self.analyst = ReportAnalysisAgent(db)
        self.matcher = MatchingAgent(db)
        self.verifier = VerificationAgent(db)
        self.notifier = NotificationAgent(db)
        self.graph = self._build_graph()

    def _node_analyze_and_persist(self, state: RecoveryGraphState) -> RecoveryGraphState:
        trace_id = state["trace_id"]
        fields = dict(state["fields"])
        image_path = state.get("image_path")
        image_bytes = state.get("image_bytes")
        image_mime = state.get("image_mime") or "image/jpeg"
        report_type = fields["report_type"]
        subject_type = f"{report_type}_item"

        analysis = self.analyst.analyze(
            trace_id=trace_id,
            fields=fields,
            image_path=image_path,
            subject_type=subject_type,
            image_bytes=image_bytes,
            image_mime=image_mime,
        )

        stored_url = image_path
        if image_bytes:
            media = StoredMedia(
                filename=state.get("image_filename") or "upload.jpg",
                content_type=image_mime,
                data=image_bytes,
            )
            self.db.add(media)
            self.db.flush()
            stored_url = f"/api/media/{media.id}"

        item = ItemReport(
            user_id=state["user_id"],
            report_type=report_type,
            title=fields["title"],
            description=fields["description"],
            category=analysis["category"],
            color=analysis["color"],
            brand=analysis["brand"],
            material=analysis["material"],
            location=fields["location"],
            latitude=fields.get("latitude"),
            longitude=fields.get("longitude"),
            incident_at=fields.get("incident_at"),
            image_path=stored_url,
            hidden_attribute=fields.get("hidden_attribute"),
            key_terms=fields.get("key_terms"),
            text_embedding=analysis["text_embedding"],
            image_embedding=analysis["image_embedding"],
            completeness_score=analysis["completeness"],
            ai_extracted_json=analysis["ai_extracted"],
            status="open",
        )
        self.db.add(item)
        self.db.flush()

        return {
            **state,
            "analysis": analysis,
            "item_id": item.id,
        }

    def _node_match_pool(self, state: RecoveryGraphState) -> RecoveryGraphState:
        new_item = self.db.query(ItemReport).filter(ItemReport.id == state["item_id"]).first()
        opposite_type = "found" if new_item.report_type == "lost" else "lost"

        candidates = (
            self.db.query(ItemReport)
            .filter(
                ItemReport.report_type == opposite_type,
                ItemReport.status.in_(["open", "matched"]),
                (ItemReport.moderation_status.is_(None)) | (ItemReport.moderation_status != "removed"),
            )
            .all()
        )
        decisions = self.matcher.evaluate_candidates(
            trace_id=state["trace_id"],
            new_item=new_item,
            candidates=candidates,
        )
        if decisions and new_item.status == "open":
            new_item.status = "matched"
            self.db.flush()

        return {
            **state,
            "match_decisions": decisions,
        }

    def _route_after_matching(self, state: RecoveryGraphState) -> str:
        decisions = state.get("match_decisions") or []
        if not decisions:
            return "finish"
        if any(d["tier"] == "auto_verify" for d in decisions):
            return "auto_verify"
        return "notify_only"

    def _node_auto_verify(self, state: RecoveryGraphState) -> RecoveryGraphState:
        trace_id = state["trace_id"]
        verified_ids: List[int] = []
        for d in state.get("match_decisions") or []:
            if d["tier"] != "auto_verify":
                continue
            match = d["match"]
            lost_item = self.db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
            found_item = self.db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
            if found_item:
                self.verifier.start(
                    trace_id=trace_id,
                    match=match,
                    lost_item=lost_item,
                    found_item=found_item,
                )
                verified_ids.append(match.id)
        return {**state, "auto_verified_ids": verified_ids}

    def _node_notify(self, state: RecoveryGraphState) -> RecoveryGraphState:
        trace_id = state["trace_id"]
        sent = 0
        for d in state.get("match_decisions") or []:
            match = d["match"]
            lost_item = self.db.query(ItemReport).filter(ItemReport.id == match.lost_item_id).first()
            found_item = self.db.query(ItemReport).filter(ItemReport.id == match.found_item_id).first()
            if lost_item:
                self.notifier.notify_match(
                    trace_id=trace_id,
                    user_id=lost_item.user_id,
                    item_title=lost_item.title,
                    score=d["score"],
                    tier=d["tier"],
                    match_id=match.id,
                    item_id=lost_item.id,
                )
                sent += 1
            if found_item:
                self.notifier.notify_match(
                    trace_id=trace_id,
                    user_id=found_item.user_id,
                    item_title=found_item.title,
                    score=d["score"],
                    tier=d["tier"],
                    match_id=match.id,
                    item_id=found_item.id,
                )
                sent += 1
        return {**state, "notifications_sent": sent}

    def _build_graph(self):
        builder = StateGraph(RecoveryGraphState)
        builder.add_node("analyze_report", self._node_analyze_and_persist)
        builder.add_node("match_pool", self._node_match_pool)
        builder.add_node("auto_verify", self._node_auto_verify)
        builder.add_node("notify_users", self._node_notify)

        builder.set_entry_point("analyze_report")
        builder.add_edge("analyze_report", "match_pool")
        builder.add_conditional_edges(
            "match_pool",
            self._route_after_matching,
            {
                "auto_verify": "auto_verify",
                "notify_only": "notify_users",
                "finish": END,
            },
        )
        builder.add_edge("auto_verify", "notify_users")
        builder.add_edge("notify_users", END)
        return builder.compile()

    def process_new_report(
        self,
        user: User,
        fields: Dict[str, Any],
        image_path: Optional[str] = None,
        image_bytes: Optional[bytes] = None,
        image_mime: str = "image/jpeg",
        image_filename: Optional[str] = None,
    ) -> Dict[str, Any]:
        trace_id = f"trc-{uuid.uuid4().hex[:10]}"
        final_state = self.graph.invoke(
            {
                "trace_id": trace_id,
                "user_id": user.id,
                "fields": fields,
                "image_path": image_path,
                "image_bytes": image_bytes,
                "image_mime": image_mime,
                "image_filename": image_filename,
            }
        )
        self.db.commit()
        item = self.db.query(ItemReport).filter(ItemReport.id == final_state["item_id"]).first()
        decisions = final_state.get("match_decisions") or []
        return {
            "trace_id": trace_id,
            "item": item,
            "suggestion": final_state["analysis"].get("suggestion"),
            "matches_found": len(decisions),
            "auto_verified_matches": final_state.get("auto_verified_ids", []),
        }
