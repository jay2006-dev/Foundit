from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=4, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ItemPublicOut(BaseModel):
    id: int
    user_id: int
    reporter_name: Optional[str] = None
    report_type: str
    title: str
    description: str
    category: Optional[str] = None
    color: Optional[str] = None
    brand: Optional[str] = None
    material: Optional[str] = None
    location: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    incident_at: Optional[datetime] = None
    image_path: Optional[str] = None
    completeness_score: float
    status: str
    moderation_status: Optional[str] = "active"
    custody_status: Optional[str] = "none"
    has_hidden_attribute: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MatchOut(BaseModel):
    id: int
    lost_item_id: int
    found_item_id: int
    confidence_score: float
    visual_score: Optional[float] = None
    text_score: Optional[float] = None
    location_score: Optional[float] = None
    time_score: Optional[float] = None
    attribute_score: Optional[float] = None
    keyword_score: Optional[float] = None
    weights_used: Optional[Dict[str, float]] = None
    match_reasons: Optional[Dict[str, Any]] = None
    driver_explanation: Optional[str] = None
    tier: str
    status: str
    created_at: datetime
    lost_item: Optional[ItemPublicOut] = None
    found_item: Optional[ItemPublicOut] = None


class DirectClaimCreate(BaseModel):
    target_item_id: int
    claimant_item_id: Optional[int] = None
    message: str = Field(..., min_length=3)


class ClaimOut(BaseModel):
    id: int
    target_item_id: int
    claimant_id: int
    claimant_name: Optional[str] = None
    claimant_item_id: Optional[int] = None
    message: str
    proof_image_path: Optional[str] = None
    status: str
    created_at: datetime


class VerificationQuestionOut(BaseModel):
    id: int
    question: str
    answered: bool = False
    passed: Optional[bool] = None
    latest_feedback: Optional[str] = None


class VerificationAnswerIn(BaseModel):
    question_id: int
    answer: str = Field(..., min_length=1)


class VerificationAnswerOut(BaseModel):
    question_id: int
    correct: bool
    confidence: float
    decision: str
    all_passed: bool
    matched_terms: List[str] = []
    explanation: str
    match_status: Optional[str] = None


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class MessageOut(BaseModel):
    id: int
    match_id: int
    sender_id: int
    sender_name: str
    content: str
    created_at: datetime


class HandoverStartIn(BaseModel):
    match_id: Optional[int] = None
    claim_id: Optional[int] = None
    item_id: int
    handover_location: str = Field(..., min_length=2, max_length=250)
    scheduled_at: Optional[datetime] = None


class HandoverVerifyIn(BaseModel):
    otp: str = Field(..., min_length=6, max_length=6)


class HandoverOut(BaseModel):
    id: int
    match_id: Optional[int] = None
    claim_id: Optional[int] = None
    item_id: int
    holder_id: int
    claimant_id: int
    handover_location: str
    scheduled_at: Optional[datetime] = None
    otp_expires_at: datetime
    status: str
    audit_receipt_hash: Optional[str] = None
    completed_at: Optional[datetime] = None
    created_at: datetime


class ChatQueryIn(BaseModel):
    query: str = Field(..., min_length=2, max_length=500)
    report_type: str = "found"  # search found items by default


class AdminModerateIn(BaseModel):
    action: str = Field(..., min_length=2, max_length=40)  # flag | restore | remove | custody_receive | custody_release
    reason: Optional[str] = None


class AdminAuditLogOut(BaseModel):
    id: int
    admin_id: int
    admin_name: Optional[str] = None
    action: str
    target_item_id: Optional[int] = None
    reason: Optional[str] = None
    created_at: datetime


class AgentDecisionOut(BaseModel):
    id: int
    trace_id: str
    agent_name: str
    subject_type: Optional[str] = None
    subject_id: Optional[int] = None
    decision: str
    reasoning: str
    confidence: Optional[float] = None
    extra: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
