import enum
from datetime import datetime
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    Boolean,
    Enum as SQLEnum,
    ForeignKey,
    JSON,
    UniqueConstraint,
    Float
)
from sqlalchemy.orm import relationship
from app.core.database import Base
from app.core.timezone import now_wib_naive


# ==========================================
# 1. ENUMS
# ==========================================
class UserRole(str, enum.Enum):
    ADMIN = "ADMIN"
    NVP = "NVP"
    NBOD = "NBOD"
    CHAPTER_PIC = "CHAPTER_PIC"
    CHAPTER_USER = "CHAPTER_USER"


class StarCategory(str, enum.Enum):
    EFFICIENCY = "EFFICIENCY"
    NETWORK = "NETWORK"
    EXPERIENCE = "EXPERIENCE"
    OUTREACH = "OUTREACH"
    IMPACT = "IMPACT"


class SubmissionStatus(str, enum.Enum):
    PENDING = "Pending"
    APPROVED = "Approved"
    REVISION_REQUESTED = "Revision Requested"
    REJECTED = "Rejected"
    NEEDS_REVISION = "Needs Revision"


# ==========================================
# 2. USER & NVP ASSIGNMENT MODELS
# ==========================================
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(255), unique=True, index=True, nullable=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(SQLEnum(UserRole), default=UserRole.CHAPTER_PIC, nullable=False)
    chapter_name = Column(String(255), nullable=True, index=True)
    is_approved = Column(Boolean, default=False)
    reset_code = Column(String(255), nullable=True)
    reset_code_expires = Column(DateTime, nullable=True)

    submissions = relationship(
        "Submission",
        back_populates="user",
        foreign_keys="Submission.submitted_by_id"
    )
    nvp_assignments = relationship(
        "NVPAssignment",
        back_populates="user",
        cascade="all, delete-orphan"
    )


class NVPAssignment(Base):
    __tablename__ = "nvp_assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_name = Column(String(100), nullable=False)
    assigned_at = Column(DateTime, default=now_wib_naive)

    user = relationship("User", back_populates="nvp_assignments")


# ==========================================
# 3. CHAPTER MODEL
# ==========================================
class Chapter(Base):
    __tablename__ = "chapters"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, index=True)
    nvp_name = Column(String(255), nullable=True, default="Unassigned")
    pic_email = Column(String(255), nullable=True, default="")


# ==========================================
# 4. STANDARD MODEL (5-STAR PROGRAM)
# ==========================================
class Standard(Base):
    __tablename__ = "standards"

    id = Column(String(50), primary_key=True, index=True)  # Format e.g., "EFF-01"
    name = Column(String(255), nullable=False)
    star = Column(SQLEnum(StarCategory), nullable=False, index=True)
    purpose = Column(Text, nullable=True)
    requirement = Column(Text, nullable=True)
    evidence_guide = Column(Text, nullable=True)
    max_score = Column(Integer, nullable=False, default=10)
    deadline = Column(String(50), nullable=True)
    active_status = Column(String(50), nullable=False, default="Active")

    submissions = relationship("Submission", back_populates="standard")


# ==========================================
# 5. SUBMISSION MODEL (5-STAR PROGRAM)
# ==========================================
class Submission(Base):
    __tablename__ = "submissions"

    id = Column(Integer, primary_key=True, index=True)
    standard_id = Column(String(50), ForeignKey("standards.id"), nullable=False, index=True)
    chapter_name = Column(String(255), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    url = Column(String(500), nullable=True)
    file = Column(String(500), nullable=True)

    status = Column(
        SQLEnum(SubmissionStatus, values_callable=lambda obj: [e.value for e in obj]),
        default=SubmissionStatus.PENDING,
        nullable=False
    )
    score_earned = Column(Integer, default=0, nullable=False)
    evaluator_notes = Column(Text, nullable=True)

    submitted_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    submitted_at = Column(DateTime, default=now_wib_naive, nullable=False)
    evaluated_at = Column(DateTime, nullable=True)

    standard = relationship("Standard", back_populates="submissions")
    user = relationship(
        "User",
        back_populates="submissions",
        foreign_keys=[submitted_by_id]
    )


# ==========================================
# 6. ANNUAL ARCHIVE MODEL
# ==========================================
class AnnualArchive(Base):
    __tablename__ = "annual_archives"

    id = Column(Integer, primary_key=True, index=True)
    year = Column(Integer, index=True, nullable=False)
    chapter_name = Column(String(255), index=True, nullable=False)
    total_score = Column(Integer, nullable=False)
    qualified_stars = Column(Integer, nullable=False)
    efficiency_band = Column(String(100), nullable=False)
    breakdown_json = Column(JSON, nullable=True)


# ==========================================
# 7. KPI SELF-ASSESSMENT MODEL
# ==========================================
class KPISubmission(Base):
    __tablename__ = "kpi_submissions"

    id = Column(Integer, primary_key=True, index=True)
    chapter_name = Column(String(255), nullable=False, index=True)
    year = Column(Integer, default=2026, nullable=False)

    membership_data = Column(JSON, nullable=True)
    legality_data = Column(JSON, nullable=True)
    poa_data = Column(JSON, nullable=True)
    impact_data = Column(JSON, nullable=True)
    skill_data = Column(JSON, nullable=True)
    national_events_data = Column(JSON, nullable=True)
    intl_events_data = Column(JSON, nullable=True)
    branding_data = Column(JSON, nullable=True)
    awarding_data = Column(JSON, nullable=True)
    misc_data = Column(JSON, nullable=True)

    evaluator_score = Column(Integer, default=0, nullable=False)
    evaluator_feedback = Column(Text, nullable=True)
    status = Column(String(50), default="Pending Evaluation", nullable=False)

    submitted_at = Column(DateTime, default=now_wib_naive, nullable=False)
    evaluated_at = Column(DateTime, nullable=True)


# ==========================================
# 7.5 KPI TEMPLATE SCHEMA MODEL (DINAMIS)
# ==========================================
class KPITemplateTab(Base):
    __tablename__ = "kpi_template_tabs"

    id = Column(String(100), primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    order_idx = Column(Integer, default=1, nullable=False)

    fields = relationship("KPITemplateField", back_populates="tab", cascade="all, delete-orphan")


class KPITemplateField(Base):
    __tablename__ = "kpi_template_fields"

    id = Column(Integer, primary_key=True, index=True)
    tab_id = Column(String(100), ForeignKey("kpi_template_tabs.id", ondelete="CASCADE"), nullable=False, index=True)
    field_key = Column(String(100), unique=True, index=True, nullable=False)
    label = Column(String(255), nullable=False)
    field_type = Column(String(50), default="text", nullable=False)
    max_score = Column(Integer, default=25, nullable=False)
    description = Column(Text, nullable=True)
    require_evidence = Column(Boolean, default=False)
    options_json = Column(JSON, nullable=True)

    tab = relationship("KPITemplateTab", back_populates="fields")


# ==========================================
# 8. HANDBOOK REFERENCE MODEL
# ==========================================
class HandbookReference(Base):
    __tablename__ = "handbook_references"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    file_url = Column(String(500), nullable=False)
    category = Column(String(100), default="General", nullable=False)
    uploaded_at = Column(DateTime, default=now_wib_naive, nullable=False)


# ==========================================
# 9. PROJECT REPORT TEMPLATE & SUBMISSIONS
# ==========================================
class ProjectReportTemplate(Base):
    __tablename__ = "project_report_templates"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    deadline = Column(String(20), nullable=True, default="2026-12-31")
    award_categories_json = Column(JSON, nullable=True)
    form_schema_json = Column(JSON, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime, default=now_wib_naive, onupdate=now_wib_naive)


class ProjectReportSubmission(Base):
    __tablename__ = "project_report_submissions"

    id = Column(Integer, primary_key=True, index=True)
    chapter_name = Column(String(120), nullable=False, index=True)
    project_title = Column(String(255), nullable=False)
    answers_json = Column(JSON, nullable=False)

    apply_national_convention = Column(Boolean, default=False, nullable=False)
    award_category = Column(String(255), nullable=True)
    award_pitch = Column(Text, nullable=True)

    status = Column(String(50), default="Submitted", nullable=False)
    evaluator_score = Column(Integer, default=0, nullable=False)
    evaluator_notes = Column(Text, nullable=True)

    submitted_at = Column(DateTime, default=now_wib_naive, nullable=False)
    updated_at = Column(DateTime, default=now_wib_naive, onupdate=now_wib_naive)


# ==========================================
# 10. SUPPORT & RESOLUTION TICKET MODELS
# ==========================================
class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id = Column(Integer, primary_key=True, index=True)
    ticket_code = Column(String(30), unique=True, nullable=False, index=True)
    chapter_name = Column(String(150), nullable=False, index=True)
    created_by_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    category = Column(String(100), nullable=False, default="Scoring Dispute")
    subject = Column(String(255), nullable=False)
    priority = Column(String(30), nullable=False, default="Normal")
    status = Column(String(30), nullable=False, default="Open", index=True)
    created_at = Column(DateTime, default=now_wib_naive, nullable=False)
    updated_at = Column(DateTime, default=now_wib_naive, onupdate=now_wib_naive, nullable=False)

    creator = relationship("User", foreign_keys=[created_by_id])
    messages = relationship(
        "TicketMessage",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="TicketMessage.created_at.asc()"
    )


class TicketMessage(Base):
    __tablename__ = "ticket_messages"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    sender_role = Column(String(30), nullable=False)
    sender_name = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    attachment_url = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=now_wib_naive, nullable=False)

    ticket = relationship("SupportTicket", back_populates="messages")


# ==========================================
# 11. IN-APP NOTIFICATION CENTER MODEL
# ==========================================
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    target_role = Column(String(30), nullable=False, default="ALL", index=True)
    chapter_name = Column(String(150), nullable=True, index=True)
    notif_type = Column(String(50), nullable=False, default="info")
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    link_tab = Column(String(50), nullable=False, default="dashboard")
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, default=now_wib_naive, nullable=False)
    
# ==========================================
# 12. MULTI-JURI AWARD SCORING & AUDIT TRAIL
# ==========================================
class AwardJuryToken(Base):
    __tablename__ = "award_jury_tokens"

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String(64), unique=True, nullable=False, index=True)
    judge_name = Column(String(255), nullable=False)
    judge_title = Column(String(255), nullable=True)
    allowed_category = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=now_wib_naive, nullable=False)


class AwardJuryScore(Base):
    __tablename__ = "award_jury_scores"
    __table_args__ = (
        UniqueConstraint("report_id", "judge_id", name="uq_report_judge"),
        UniqueConstraint("report_id", "jury_token_id", name="uq_report_token"),
    )

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("project_report_submissions.id", ondelete="CASCADE"), nullable=False, index=True)
    judge_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    jury_token_id = Column(Integer, ForeignKey("award_jury_tokens.id", ondelete="CASCADE"), nullable=True)
    judge_name = Column(String(255), nullable=False)
    section_scores_json = Column(JSON, nullable=True)
    total_score = Column(Float, nullable=False, default=0.0)
    comments = Column(Text, nullable=True)
    scored_at = Column(DateTime, default=now_wib_naive, onupdate=now_wib_naive, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_email = Column(String(255), nullable=False)
    actor_name = Column(String(255), nullable=False)
    actor_role = Column(String(30), nullable=False)
    action_type = Column(String(60), nullable=False, index=True)  # SCORE_UPDATE | DEADLINE_CHANGE | ROLLOVER | REMINDER_BLAST | JURY_SCORE
    target_entity = Column(String(120), nullable=False)
    details = Column(Text, nullable=False)
    created_at = Column(DateTime, default=now_wib_naive, nullable=False, index=True)