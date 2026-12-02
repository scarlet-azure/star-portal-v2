from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field, AliasChoices

from app.models.models import StarCategory, SubmissionStatus, UserRole


# ==========================================
# 0. CHAPTER SCHEMAS
# ==========================================
class ChapterBase(BaseModel):
    name: str
    nvp_name: Optional[str] = None


class ChapterCreate(ChapterBase):
    pass


class ChapterResponse(ChapterBase):
    id: Optional[int] = None
    nvp_name: Optional[str] = "Unassigned"
    nvp_email: Optional[str] = ""
    assigned_nvps: List[Dict[str, str]] = []
    pic_email: Optional[str] = None
    total_score: int = 0
    pending_reviews: int = 0

    model_config = {"from_attributes": True}


# ==========================================
# 1. AUTH & USER SCHEMAS
# ==========================================
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    email: Optional[str] = None
    role: Optional[UserRole] = None


class RegisterRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: Optional[str] = "CHAPTER_USER"  # "CHAPTER_USER" (PIC), "NVP", atau "NBOD"
    chapter_name: Optional[str] = None
    assigned_chapters: List[str] = []
    nbod_position: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    role: UserRole = UserRole.CHAPTER_USER
    chapter_name: Optional[str] = None
    assigned_chapters: List[str] = []


class UserResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    chapter_name: Optional[str] = None
    assigned_chapters: List[str] = []

    model_config = {"from_attributes": True}


# ==========================================
# 2. STANDARD SCHEMAS (5-STAR PROGRAM)
# ==========================================
class StandardBase(BaseModel):
    id: str
    star: StarCategory
    name: str
    purpose: Optional[str] = None
    requirement: Optional[str] = None
    evidence_guide: Optional[str] = None
    max_score: int = 10
    active_status: str = "Active"


class StandardCreate(StandardBase):
    pass


class StandardUpdate(BaseModel):
    name: Optional[str] = None
    purpose: Optional[str] = None
    requirement: Optional[str] = None
    evidence_guide: Optional[str] = None
    max_score: Optional[int] = None
    active_status: Optional[str] = None


class StandardResponse(StandardBase):
    model_config = {"from_attributes": True}


# ==========================================
# 3. SUBMISSION SCHEMAS
# ==========================================
class SubmissionCreate(BaseModel):
    standard_id: str
    title: str
    description: str
    evidence_url: Optional[str] = None


class SubmissionReview(BaseModel):
    status: SubmissionStatus
    score_earned: int
    evaluator_notes: Optional[str] = None


class SubmissionResponse(BaseModel):
    id: int
    chapter_name: str
    standard_id: str
    title: str
    description: str
    evidence_url: Optional[str] = Field(None, validation_alias=AliasChoices("url", "evidence_url"))
    file_path: Optional[str] = Field(None, validation_alias=AliasChoices("file", "file_path"))
    status: SubmissionStatus
    score_earned: int
    evaluator_notes: Optional[str] = None
    submitted_at: datetime

    model_config = {
        "from_attributes": True,
        "populate_by_name": True
    }


# ==========================================
# 4. LEADERBOARD SCHEMAS
# ==========================================
class StarBreakdown(BaseModel):
    Efficiency: int = 0
    Network: int = 0
    Experience: int = 0
    Outreach: int = 0
    Impact: int = 0


class LeaderboardEntry(BaseModel):
    rank: int
    chapter_name: str
    qualified_stars: int
    efficiency_band: str
    total_score: int
    breakdown: StarBreakdown


# ==========================================
# 5. KPI SELF-ASSESSMENT SCHEMAS
# ==========================================
class KPIFieldOptionSchema(BaseModel):
    label: str
    score: int


class KPIFieldSchema(BaseModel):
    key: str
    label: str
    type: str = "text"
    max_score: int = 25
    description: Optional[str] = None
    require_evidence: Optional[bool] = False
    options: Optional[List[KPIFieldOptionSchema]] = None


class KPITabSchema(BaseModel):
    id: str
    title: str
    order: int = 1
    fields: List[KPIFieldSchema] = []


class KPISubmissionCreate(BaseModel):
    chapter_name: str
    year: int = 2026
    membership_data: Optional[Dict[str, Any]] = None
    legality_data: Optional[Dict[str, Any]] = None
    poa_data: Optional[Dict[str, Any]] = None
    impact_data: Optional[Dict[str, Any]] = None
    skill_data: Optional[Dict[str, Any]] = None
    national_events_data: Optional[Dict[str, Any]] = None
    intl_events_data: Optional[Dict[str, Any]] = None
    branding_data: Optional[Dict[str, Any]] = None
    awarding_data: Optional[Dict[str, Any]] = None
    misc_data: Optional[Dict[str, Any]] = None
    form_data: Optional[Dict[str, Any]] = None
    status: Optional[str] = "Submitted"


class KPISubmissionReview(BaseModel):
    evaluator_score: int
    evaluator_feedback: Optional[str] = None
    status: str


class KPISubmissionResponse(BaseModel):
    id: int
    chapter_name: str
    year: int
    membership_data: Optional[Dict[str, Any]] = None
    legality_data: Optional[Dict[str, Any]] = None
    poa_data: Optional[Dict[str, Any]] = None
    impact_data: Optional[Dict[str, Any]] = None
    skill_data: Optional[Dict[str, Any]] = None
    national_events_data: Optional[Dict[str, Any]] = None
    intl_events_data: Optional[Dict[str, Any]] = None
    branding_data: Optional[Dict[str, Any]] = None
    awarding_data: Optional[Dict[str, Any]] = None
    misc_data: Optional[Dict[str, Any]] = None
    evaluator_score: int
    evaluator_feedback: Optional[str] = None
    status: str
    submitted_at: datetime
    evaluated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ==========================================
# 6. HANDBOOK & KPI LEADERBOARD SCHEMAS
# ==========================================
class KPILeaderboardEntry(BaseModel):
    rank: int
    chapter_name: str
    kpi_score: int
    status: str
    submitted_at: Optional[datetime] = None


class HandbookCreate(BaseModel):
    title: str
    description: Optional[str] = None
    file_url: str
    category: str = "Handbook"


class HandbookResponse(HandbookCreate):
    id: int
    uploaded_at: datetime

    model_config = {"from_attributes": True}