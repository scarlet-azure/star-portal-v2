import json
from datetime import datetime
from typing import Optional, Dict
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.models.models import User, AwardJuryToken, AuditLog

router = APIRouter()


class JuryScorePayload(BaseModel):
    section_scores: Dict[str, float]
    comments: Optional[str] = ""


def record_audit_log(
    db: Session,
    action_type: str,
    target_entity: str,
    details: str,
    user: Optional[User] = None
):
    """Mencatat jejak audit keamanan sistem secara non-blocking."""
    try:
        role_str = (
            user.role.value if (user and hasattr(user.role, "value"))
            else (str(user.role) if user else "ADMIN")
        )
        log = AuditLog(
            actor_email=user.email if user else "system@jciindonesia.com",
            actor_name=user.full_name if user else "National Evaluator",
            actor_role=role_str,
            action_type=action_type,
            target_entity=target_entity,
            details=details
        )
        db.add(log)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Warning audit log gagal disimpan: {e}")


def validate_jury_token(db: Session, token_str: str) -> AwardJuryToken:
    tok = db.query(AwardJuryToken).filter(AwardJuryToken.token == token_str.strip()).first()
    if not tok or not tok.is_active:
        raise HTTPException(status_code=403, detail="Tautan token juri tidak valid atau sudah dinonaktifkan.")
    if tok.expires_at and now_wib_naive() > tok.expires_at:
        raise HTTPException(status_code=403, detail="Masa berlaku tautan token juri telah berakhir.")
    return tok


def parse_report_answers(raw_answers) -> dict:
    if isinstance(raw_answers, dict):
        return dict(raw_answers)
    if isinstance(raw_answers, str) and raw_answers.strip():
        try:
            parsed = json.loads(raw_answers)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}
    return {}


from . import jury_tokens, jury_portal, awards, reminders, digest_audit
from app.core.timezone import now_wib_naive

router.include_router(jury_tokens.router)
router.include_router(jury_portal.router)
router.include_router(awards.router)
router.include_router(reminders.router)
router.include_router(digest_audit.router)