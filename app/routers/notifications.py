from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.models.models import (
    User, UserRole, NVPAssignment, Chapter, Standard, Submission, Notification
)
from app.core.timezone import now_wib_naive

router = APIRouter()
WIB = timezone(timedelta(hours=7))


def push_notification(
    db: Session,
    title: str,
    message: str,
    target_role: str = "CHAPTER",
    chapter_name: Optional[str] = None,
    notif_type: str = "info",
    link_tab: str = "dashboard"
):
    """Helper universal untuk mencatat notifikasi baru dari router mana saja."""
    try:
        notif = Notification(
            target_role=target_role,
            chapter_name=chapter_name.strip() if chapter_name else None,
            notif_type=notif_type,
            title=title.strip(),
            message=message.strip(),
            link_tab=link_tab,
            is_read=False
        )
        db.add(notif)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Warning gagal menyimpan notifikasi: {e}")


def get_viewer_scope(db: Session, user: Optional[User], chapter_param: Optional[str] = None):
    if user and user.role == UserRole.ADMIN:
        return "ADMIN", None

    if user and user.role == UserRole.NVP:
        rows = db.query(NVPAssignment).filter(NVPAssignment.user_id == user.id).all()
        chaps = [r.chapter_name.replace("JCI ", "").strip().lower() for r in rows if r.chapter_name]
        if not chaps and user.full_name:
            c_rows = db.query(Chapter).filter(Chapter.nvp_name.ilike(f"%{user.full_name.strip()}%")).all()
            chaps = [c.name.replace("JCI ", "").strip().lower() for c in c_rows if c.name]
        return "NVP", chaps

    target_chap = (user.chapter_name if (user and user.chapter_name) else chapter_param) or ""
    clean_c = target_chap.replace("JCI ", "").strip().lower()
    return "CHAPTER", ([clean_c] if clean_c else [])


def generate_dynamic_deadline_reminders(db: Session, allowed_chapters: list[str]) -> list[dict]:
    """Menghasilkan pengingat deadline H-7 secara dinamis berdasarkan Standard.deadline."""
    if not allowed_chapters:
        return []

    now_date = datetime.now(WIB).date()
    limit_date = now_date + timedelta(days=7)
    reminders = []

    standards = db.query(Standard).filter(
        Standard.deadline.isnot(None),
        Standard.active_status == "Active"
    ).all()

    for std in standards:
        clean_dl = str(std.deadline).strip()
        if not clean_dl:
            continue
        try:
            due_dt = datetime.strptime(clean_dl[:10], "%Y-%m-%d").date()
        except Exception:
            continue

        if now_date <= due_dt <= limit_date:
            days_left = (due_dt - now_date).days
            for chap_clean in allowed_chapters:
                subs = db.query(Submission).filter(Submission.standard_id == std.id).all()
                has_submitted = any(
                    (s.chapter_name or "").replace("JCI ", "").strip().lower() == chap_clean
                    and (s.status.value if hasattr(s.status, "value") else str(s.status)).lower() in {"pending", "approved"}
                    for s in subs
                )
                if not has_submitted:
                    day_label = "HARI INI" if days_left == 0 else f"H-{days_left}"
                    reminders.append({
                        "id": f"dl-{std.id}-{chap_clean}",
                        "notif_type": "deadline",
                        "title": f"Tenggat Waktu {day_label}: {std.id}",
                        "message": f"Standard '{std.name}' jatuh tempo pada {due_dt.strftime('%d %b %Y')} dan belum disubmit.",
                        "link_tab": "standards",
                        "is_read": False,
                        "is_dynamic": True,
                        "created_at": now_wib_naive()
                    })
    return reminders


def filter_notifications_for_viewer(db: Session, scope_role: str, allowed_chapters: Optional[list[str]]):
    all_rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(60).all()
    filtered = []
    for n in all_rows:
        if scope_role == "ADMIN":
            if n.target_role in {"ADMIN", "ALL"}:
                filtered.append(n)
        else:
            if n.target_role in {"CHAPTER", "ALL"}:
                clean_n = (n.chapter_name or "").replace("JCI ", "").strip().lower()
                if not clean_n or (allowed_chapters and clean_n in allowed_chapters):
                    filtered.append(n)
    return filtered


@router.get("/unread-count")
def get_unread_notifications_count(
    chapter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    scope_role, allowed_chapters = get_viewer_scope(db, current_user, chapter)
    rows = filter_notifications_for_viewer(db, scope_role, allowed_chapters)
    unread_db = sum(1 for n in rows if not n.is_read)

    dyn_count = 0
    if scope_role != "ADMIN" and allowed_chapters:
        dyn_count = len(generate_dynamic_deadline_reminders(db, allowed_chapters))

    return {"count": unread_db + dyn_count}


@router.get("")
@router.get("/")
def list_notifications(
    chapter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    scope_role, allowed_chapters = get_viewer_scope(db, current_user, chapter)
    rows = filter_notifications_for_viewer(db, scope_role, allowed_chapters)

    result = [
        {
            "id": n.id,
            "notif_type": n.notif_type,
            "chapter_name": n.chapter_name,
            "title": n.title,
            "message": n.message,
            "link_tab": n.link_tab,
            "is_read": bool(n.is_read),
            "is_dynamic": False,
            "created_at": n.created_at
        }
        for n in rows
    ]

    if scope_role != "ADMIN" and allowed_chapters:
        dyn_items = generate_dynamic_deadline_reminders(db, allowed_chapters)
        result = dyn_items + result

    return result[:40]


@router.put("/read-all")
def mark_all_notifications_read(
    chapter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    scope_role, allowed_chapters = get_viewer_scope(db, current_user, chapter)
    rows = filter_notifications_for_viewer(db, scope_role, allowed_chapters)
    for n in rows:
        if not n.is_read:
            n.is_read = True
    db.commit()
    return {"message": "Seluruh notifikasi ditandai sudah dibaca."}


@router.put("/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    db: Session = Depends(get_db)
):
    notif = db.query(Notification).filter(Notification.id == notif_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notifikasi tidak ditemukan.")
    notif.is_read = True
    db.commit()
    return {"message": "Notifikasi dibaca."}