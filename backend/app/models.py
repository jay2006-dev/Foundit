from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base, utc_now


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(30), default="user", nullable=False)  # user | admin
    created_at = Column(DateTime, default=utc_now, nullable=False)

    items = relationship("ItemReport", back_populates="user")


class ItemReport(Base):
    __tablename__ = "item_reports"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    report_type = Column(String(16), nullable=False, index=True)  # lost | found
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(80), nullable=True)
    color = Column(String(60), nullable=True)
    brand = Column(String(80), nullable=True)
    material = Column(String(80), nullable=True)
    location = Column(String(200), nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    incident_at = Column(DateTime, nullable=True)
    image_path = Column(String(500), nullable=True)

    # TRACE zero-leakage vaulted fields (never exposed to claimants)
    hidden_attribute = Column(Text, nullable=True)
    key_terms = Column(String(300), nullable=True)

    # Precomputed multimodal vectors
    text_embedding = Column(JSON, nullable=True)
    image_embedding = Column(JSON, nullable=True)

    completeness_score = Column(Float, default=0.0, nullable=False)
    ai_extracted_json = Column(JSON, nullable=True)
    status = Column(String(30), default="open", nullable=False, index=True)  # open | matched | claimed | returned
    moderation_status = Column(String(30), default="active", nullable=True)  # active | flagged | removed
    custody_status = Column(String(30), default="none", nullable=True)  # none | in_custody | released
    created_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="items")


class Match(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lost_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)
    found_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)

    confidence_score = Column(Float, nullable=False)
    visual_score = Column(Float, nullable=True)
    text_score = Column(Float, nullable=True)
    location_score = Column(Float, nullable=True)
    time_score = Column(Float, nullable=True)
    attribute_score = Column(Float, nullable=True)
    keyword_score = Column(Float, nullable=True)

    weights_used = Column(JSON, nullable=True)
    match_reasons = Column(JSON, nullable=True)
    driver_explanation = Column(Text, nullable=True)

    tier = Column(String(30), default="candidate", nullable=False)  # candidate | auto_verify
    status = Column(String(30), default="pending", nullable=False)  # pending | verifying | verified | rejected | returned
    created_at = Column(DateTime, default=utc_now, nullable=False)

    lost_item = relationship("ItemReport", foreign_keys=[lost_item_id])
    found_item = relationship("ItemReport", foreign_keys=[found_item_id])


class Claim(Base):
    __tablename__ = "claims"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    target_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)
    claimant_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    claimant_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=True)
    message = Column(Text, nullable=False)
    proof_image_path = Column(String(500), nullable=True)
    status = Column(String(30), default="pending", nullable=False)  # pending | verifying | approved | rejected
    created_at = Column(DateTime, default=utc_now, nullable=False)

    target_item = relationship("ItemReport", foreign_keys=[target_item_id])
    claimant = relationship("User", foreign_keys=[claimant_id])


class VerificationQuestion(Base):
    __tablename__ = "verification_questions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=True, index=True)
    question = Column(Text, nullable=False)
    ground_truth = Column(Text, nullable=False)
    key_terms = Column(String(300), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class VerificationAttempt(Base):
    __tablename__ = "verification_attempts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    question_id = Column(Integer, ForeignKey("verification_questions.id"), nullable=False, index=True)
    claimant_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    submitted_answer = Column(Text, nullable=False)
    is_correct = Column(Boolean, nullable=False)
    ai_confidence = Column(Float, nullable=False)
    matched_terms = Column(JSON, nullable=True)
    explanation = Column(Text, nullable=True)
    attempted_at = Column(DateTime, default=utc_now, nullable=False)


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    sender = relationship("User", foreign_keys=[sender_id])


class Handover(Base):
    __tablename__ = "handovers"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=True, index=True)
    item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)
    holder_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    claimant_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    handover_location = Column(String(250), nullable=False)
    scheduled_at = Column(DateTime, nullable=True)
    otp_hash = Column(String(128), nullable=False)
    otp_code_for_claimant = Column(String(10), nullable=False)
    otp_expires_at = Column(DateTime, nullable=False)
    status = Column(String(30), default="scheduled", nullable=False)  # scheduled | completed | cancelled
    audit_receipt_hash = Column(String(128), nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    type = Column(String(50), nullable=False)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    urgency = Column(String(20), default="normal", nullable=False)  # normal | high
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True)
    item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class StoredMedia(Base):
    __tablename__ = "stored_media"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    filename = Column(String(255), nullable=False)
    content_type = Column(String(100), default="image/jpeg", nullable=False)
    data = Column(LargeBinary, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    admin_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    action = Column(String(60), nullable=False)
    target_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    admin = relationship("User", foreign_keys=[admin_id])


class AgentDecision(Base):
    __tablename__ = "agent_decisions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    trace_id = Column(String(64), nullable=False, index=True)
    agent_name = Column(String(80), nullable=False, index=True)
    subject_type = Column(String(50), nullable=True)
    subject_id = Column(Integer, nullable=True)
    decision = Column(String(100), nullable=False)
    reasoning = Column(Text, nullable=False)
    confidence = Column(Float, nullable=True)
    extra = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)
