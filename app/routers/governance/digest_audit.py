from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.models.models import User, UserRole, Chapter, Submission, AuditLog
from app.utils import calculate_chapter_scores

router = APIRouter()


@router.get("/nvp/weekly-digest")
def get_nvp_weekly_digest(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Scorecard mingguan untuk NVP: membandingkan chapter binaan vs rata-rata nasional."""
    all_chapters = db.query(Chapter).all()
    all_scores = []
    chap_metrics = {}

    for c in all_chapters:
        sc = calculate_chapter_scores(db, c.name)
        all_scores.append(sc["total_score"])
        clean_c = c.name.replace("JCI ", "").strip().lower()
        subs = db.query(Submission).filter(Submission.chapter_name.ilike(f"%{clean_c}%")).all()
        revisions = sum(
            1 for s in subs
            if (s.status.value if hasattr(s.status, "value") else str(s.status)).lower() in {"rejected", "revision requested", "needs revision"}
        )
        pending = sum(
            1 for s in subs
            if (s.status.value if hasattr(s.status, "value") else str(s.status)).lower() == "pending"
        )
        chap_metrics[clean_c] = {
            "chapter_name": c.name,
            "nvp_name": c.nvp_name or "Unassigned",
            "total_score": sc["total_score"],
            "qualified_stars": sc["qualified_stars"],
            "efficiency_band": sc["efficiency_band"],
            "pending_count": pending,
            "revision_count": revisions
        }

    national_avg = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0.0

    supervised = list(chap_metrics.values())
    if current_user and current_user.role == UserRole.NVP:
        allowed = [a.chapter_name.replace("JCI ", "").strip().lower() for a in current_user.nvp_assignments]
        if not allowed and current_user.full_name:
            allowed = [
                k for k, v in chap_metrics.items()
                if current_user.full_name.strip().lower() in (v["nvp_name"] or "").lower()
            ]
        supervised = [chap_metrics[k] for k in allowed if k in chap_metrics]

    supervised.sort(key=lambda x: x["total_score"])
    sup_avg = round(sum(x["total_score"] for x in supervised) / len(supervised), 1) if supervised else 0.0

    return {
        "national_avg_score": national_avg,
        "supervised_avg_score": sup_avg,
        "chapters": supervised
    }


@router.get("/audit-logs")
def get_security_audit_logs(
    action_type: Optional[str] = None,
    limit: int = 80,
    db: Session = Depends(get_db)
):
    query = db.query(AuditLog)
    if action_type and action_type.upper() != "ALL":
        query = query.filter(AuditLog.action_type == action_type.upper())
    return query.order_by(AuditLog.created_at.desc()).limit(limit).all()