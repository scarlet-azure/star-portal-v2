import json
import secrets
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.models.models import User, UserRole, Chapter, NVPAssignment
from app.schemas.schemas import (
    RegisterRequest,
    LoginRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest
)
from app.utils import send_reset_email

router = APIRouter()


def resolve_nvp_chapters(db: Session, user: User) -> list[str]:
    """
    Mengambil daftar chapter yang dibina oleh NVP:
    1. Tabel eksplisit nvp_assignments berdasarkan user_id
    2. Kolom Chapter.nvp_name berdasarkan full_name user
    3. Fallback JSON array atau daftar koma di User.chapter_name
    """
    rows = db.query(NVPAssignment).filter(NVPAssignment.user_id == user.id).all()
    if rows:
        return [r.chapter_name for r in rows if r.chapter_name]

    assigned = []
    if user.full_name:
        chaps = db.query(Chapter).filter(Chapter.nvp_name.ilike(f"%{user.full_name.strip()}%")).all()
        assigned = [c.name for c in chaps if c.name]

    if not assigned and user.chapter_name:
        raw = user.chapter_name.strip()
        if raw.startswith("["):
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    assigned = [str(x).strip() for x in parsed if str(x).strip()]
            except Exception:
                pass
        else:
            assigned = [c.strip() for c in raw.split(",") if c.strip()]

    return assigned


@router.post("/login")
def login(data: LoginRequest, db: Session = Depends(get_db)):
    if hasattr(data, "website_hp") and getattr(data, "website_hp"):
        raise HTTPException(status_code=400, detail="Bot activity detected.")

    user = db.query(User).filter(User.email == data.email.strip()).first()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Email atau password yang Anda masukkan salah.")

    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)

    if role_str != "ADMIN" and not user.is_approved:
        raise HTTPException(status_code=403, detail="Akun Anda masih menunggu persetujuan dari National Evaluator Desk.")

    assigned_chapters = resolve_nvp_chapters(db, user) if role_str == "NVP" else []
    default_chapter = (
        assigned_chapters[0]
        if (role_str == "NVP" and assigned_chapters)
        else (user.chapter_name or "JCI Jakarta")
    )

    token_str = create_access_token(
        data={
            "sub": user.email,
            "role": role_str,
            "chapter_name": default_chapter,
            "assigned_chapters": assigned_chapters
        }
    )

    return {
        "message": "Login berhasil",
        "access_token": token_str,
        "token": token_str,
        "token_type": "bearer",
        "email": user.email,
        "full_name": user.full_name or user.email,
        "role": role_str,
        "chapter_name": default_chapter,
        "assigned_chapters": assigned_chapters
    }


@router.post("/register")
def register_pic(data: RegisterRequest, db: Session = Depends(get_db)):
    existing_user = db.query(User).filter(User.email == data.email.strip()).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email sudah terdaftar.")

    req_role = (data.role or "CHAPTER_USER").upper().strip()
    is_nvp = req_role == "NVP"
    is_nbod = req_role == "NBOD"
    clean_chapters = []

    if is_nvp:
        clean_chapters = [c.strip() for c in (data.assigned_chapters or []) if c.strip()]
        if not clean_chapters:
            raise HTTPException(status_code=400, detail="Silakan pilih minimal 1 chapter binaan untuk NVP.")
        assigned_role = UserRole.NVP
        primary_chapter = clean_chapters[0]
        role_label = "NVP"
    elif is_nbod:
        assigned_role = UserRole.NBOD
        nbod_pos = (getattr(data, "nbod_position", None) or "National Board Director").strip()
        primary_chapter = f"NBOD ({nbod_pos})"
        role_label = "NBOD"
    else:
        if not data.chapter_name or not data.chapter_name.strip():
            raise HTTPException(status_code=400, detail="Silakan pilih Chapter asal Anda.")
        assigned_role = UserRole.CHAPTER_USER
        primary_chapter = data.chapter_name.strip()
        role_label = "Chapter PIC"

    new_user = User(
        full_name=data.full_name.strip(),
        email=data.email.strip(),
        username=data.email.strip(),
        hashed_password=hash_password(data.password),
        role=assigned_role,
        chapter_name=primary_chapter,
        is_approved=False
    )
    db.add(new_user)
    db.flush()

    if is_nvp:
        for ch_name in clean_chapters:
            db.add(NVPAssignment(user_id=new_user.id, chapter_name=ch_name))

    db.commit()
    return {
        "message": f"Registrasi akun {role_label} berhasil! Akun Anda sedang menunggu persetujuan dari National Evaluator Desk."
    }


@router.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email.strip()).first()
    if not user:
        raise HTTPException(status_code=404, detail="Email tidak terdaftar.")

    code = f"{secrets.randbelow(899999) + 100000}"
    user.reset_code = code
    user.reset_code_expires = datetime.now() + timedelta(minutes=15)
    db.commit()

    send_reset_email(data.email, code)
    return {"message": f"Kode OTP verifikasi telah dikirim ke email {data.email}."}


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email.strip(), User.reset_code == data.code.strip()).first()
    if not user or not user.reset_code_expires or user.reset_code_expires < datetime.now():
        raise HTTPException(status_code=400, detail="Kode verifikasi salah atau telah kadaluarsa.")

    user.hashed_password = hash_password(data.new_password)
    user.reset_code = None
    user.reset_code_expires = None
    db.commit()
    return {"message": "Password berhasil diperbarui! Silakan login kembali."}