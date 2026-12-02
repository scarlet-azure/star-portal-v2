import secrets
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.models.models import User, AwardJuryToken
from . import record_audit_log
from app.core.timezone import now_wib_naive

router = APIRouter()


class CreateJuryTokenPayload(BaseModel):
    judge_name: str
    judge_title: Optional[str] = "National Award Judge"
    allowed_category: Optional[str] = ""
    valid_days: int = 14


@router.get("/jury-tokens")
def list_jury_tokens(db: Session = Depends(get_db)):
    tokens = db.query(AwardJuryToken).order_by(AwardJuryToken.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "token": t.token,
            "judge_name": t.judge_name,
            "judge_title": t.judge_title,
            "allowed_category": t.allowed_category,
            "is_active": bool(t.is_active),
            "expires_at": t.expires_at.isoformat() if t.expires_at else None,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in tokens
    ]


@router.post("/jury-tokens")
def create_jury_token(
    payload: CreateJuryTokenPayload,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    token_code = f"JRY-{secrets.token_hex(5).upper()}"
    j_name = payload.judge_name.strip()
    j_title = (payload.judge_title or "National Award Judge").strip()
    j_cat = (payload.allowed_category or "").strip() or None

    new_tok = AwardJuryToken(
        token=token_code,
        judge_name=j_name,
        judge_title=j_title,
        allowed_category=j_cat,
        is_active=True,
        expires_at=now_wib_naive() + timedelta(days=max(1, payload.valid_days))
    )
    db.add(new_tok)
    db.commit()
    db.refresh(new_tok)
    tok_id = new_tok.id

    record_audit_log(
        db=db,
        action_type="JURY_TOKEN_CREATED",
        target_entity=j_name,
        details=f"Membuat token penjurian {token_code} (Kategori: {j_cat or 'Semua Kategori'})",
        user=current_user
    )

    return {
        "id": tok_id,
        "token": token_code,
        "judge_name": j_name,
        "judge_title": j_title,
        "allowed_category": j_cat,
        "is_active": True
    }


@router.patch("/jury-tokens/{token_id}/toggle")
def toggle_jury_token_status(token_id: int, db: Session = Depends(get_db)):
    tok = db.query(AwardJuryToken).filter(AwardJuryToken.id == token_id).first()
    if not tok:
        raise HTTPException(status_code=404, detail="Token juri tidak ditemukan.")
    tok.is_active = not tok.is_active
    db.commit()
    return {"message": f"Status token {tok.judge_name} diubah menjadi {'Aktif' if tok.is_active else 'Nonaktif'}."}


@router.delete("/jury-tokens/{token_id}")
def delete_jury_token(
    token_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    tok = db.query(AwardJuryToken).filter(AwardJuryToken.id == token_id).first()
    if not tok:
        raise HTTPException(status_code=404, detail="Token juri tidak ditemukan.")
    j_name = tok.judge_name
    t_code = tok.token
    db.delete(tok)
    db.commit()

    record_audit_log(
        db=db,
        action_type="JURY_TOKEN_DELETED",
        target_entity=j_name,
        details=f"Menghapus token penjurian {t_code}.",
        user=current_user
    )
    return {"message": f"Token juri {j_name} berhasil dihapus."}