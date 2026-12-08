from typing import Any, Dict, List, Optional

from app.agents.base import Agent
from app.models import (
    ItemReport,
    Match,
    VerificationAttempt,
    VerificationQuestion,
)
from app.services.verification import (
    generate_zero_leakage_questions,
    grade_verification_answer,
)


class VerificationAgent(Agent):
    name = "VerificationAgent"

    def _rigor_question_count(self, confidence: float) -> int:
        if confidence >= 0.85:
            return 1
        if confidence >= 0.65:
            return 2
        return 3

    def start(
        self,
        trace_id: str,
        match: Match,
        lost_item: Optional[ItemReport],
        found_item: ItemReport,
        claim_id: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        # Avoid regenerating if questions already exist for this match
        existing_qs = (
            self.db.query(VerificationQuestion)
            .filter(VerificationQuestion.match_id == match.id)
            .all()
        )
        if existing_qs:
            return [{"question_id": q.id, "question": q.question} for q in existing_qs]

        n = self._rigor_question_count(float(match.confidence_score))
        self.log_decision(
            trace_id=trace_id,
            decision=f"generate_{n}_zero_leakage_questions",
            reasoning=(
                f"Match confidence {match.confidence_score:.2f} selected rigor level {n} question(s) "
                f"from vaulted found-item details without revealing identifying attributes."
            ),
            subject_type="match",
            subject_id=match.id,
            confidence=float(match.confidence_score),
        )

        lost_dict = {
            "title": lost_item.title if lost_item else "",
            "description": lost_item.description if lost_item else "",
            "brand": lost_item.brand if lost_item else "",
            "color": lost_item.color if lost_item else "",
            "location": lost_item.location if lost_item else "",
        }
        found_dict = {
            "title": found_item.title,
            "description": found_item.description,
            "brand": found_item.brand,
            "color": found_item.color,
            "location": found_item.location,
            "hidden_attribute": found_item.hidden_attribute,
            "key_terms": found_item.key_terms,
        }

        generated = generate_zero_leakage_questions(lost_dict, found_dict, n=n)
        saved: List[Dict[str, Any]] = []

        for q in generated:
            vq = VerificationQuestion(
                match_id=match.id,
                claim_id=claim_id,
                question=q["question"],
                ground_truth=q["ground_truth"],
                key_terms=q.get("key_terms") or "",
            )
            self.db.add(vq)
            self.db.flush()
            saved.append({"question_id": vq.id, "question": vq.question})

        match.status = "verifying"
        self.db.flush()
        return saved

    def submit_answer(
        self,
        trace_id: str,
        match: Match,
        question: VerificationQuestion,
        claimant_id: int,
        answer: str,
    ) -> Dict[str, Any]:
        grading = grade_verification_answer(
            question=question.question,
            ground_truth=question.ground_truth,
            claimant_answer=answer,
            key_terms=question.key_terms,
        )

        correct = bool(grading["correct"])
        confidence = float(grading["confidence"])
        matched_terms = grading.get("matched_terms", [])

        attempt = VerificationAttempt(
            question_id=question.id,
            claimant_id=claimant_id,
            submitted_answer=answer,
            is_correct=correct,
            ai_confidence=confidence,
            matched_terms=matched_terms,
            explanation=grading.get("explanation", ""),
        )
        self.db.add(attempt)
        self.db.flush()

        all_questions = (
            self.db.query(VerificationQuestion)
            .filter(VerificationQuestion.match_id == match.id)
            .all()
        )

        latest_outcomes = []
        for q in all_questions:
            latest = (
                self.db.query(VerificationAttempt)
                .filter(VerificationAttempt.question_id == q.id)
                .order_by(VerificationAttempt.attempted_at.desc(), VerificationAttempt.id.desc())
                .first()
            )
            latest_outcomes.append(latest)

        answered = [o for o in latest_outcomes if o is not None]
        all_passed = len(answered) == len(all_questions) and all(o.is_correct for o in answered)

        borderline = (
            not correct
            and 0.35 <= confidence <= 0.65
        )

        if all_passed:
            match.status = "verified"
            decision = "connect"
            reasoning = "Claimant passed all zero-leakage verification checks; unlocking messaging & handover."
        elif borderline:
            decision = "retry_borderline_answer"
            reasoning = (
                f"Answer confidence {confidence:.2f} is ambiguous; allowing claimant to clarify or retry."
            )
        elif not correct and confidence > 0.65:
            match.status = "rejected"
            decision = "reject"
            reasoning = (
                f"Claimant failed ownership challenge with high confidence ({confidence:.2f}); flagged as potential false claim."
            )
        else:
            decision = "awaiting_more_answers"
            reasoning = "Question answered; waiting for remaining verification questions."

        self.log_decision(
            trace_id=trace_id,
            decision=decision,
            reasoning=reasoning,
            subject_type="match",
            subject_id=match.id,
            confidence=confidence,
            extra={
                "question_id": question.id,
                "correct": correct,
                "matched_terms": matched_terms,
            },
        )
        self.db.flush()

        return {
            "question_id": question.id,
            "correct": correct,
            "confidence": confidence,
            "decision": decision,
            "all_passed": all_passed,
            "matched_terms": matched_terms,
            "explanation": grading.get("explanation", ""),
            "match_status": match.status,
        }
