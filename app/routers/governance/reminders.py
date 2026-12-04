from typing import Optional, List
from fastapi import APIRouter, Depends, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.models.models import User, UserRole, Chapter, Submission
from app.routers.notifications import push_notification
from app.utils import calculate_chapter_scores, send_ticket_notification_email
from . import record_audit_log

router = APIRouter()


def _evaluate_blast_recipients(db: Session, mode: str) -> List[dict]:
    chapters = db.query(Chapter).order_by(Chapter.name.asc()).all()
    recipients = []

    for chap in chapters:
        clean_c = chap.name.replace("JCI ", "").strip()
        subs = db.query(Submission).filter(Submission.chapter_name.ilike(f"%{clean_c}%")).all()

        rev_items = [
            s.standard_id for s in subs
            if (s.status.value if hasattr(s.status, "value") else str(s.status)).lower() in {"rejected", "revision requested", "needs revision"}
        ]
        scores = calculate_chapter_scores(db, chap.name)

        pic_email = (chap.pic_email or "").strip()
        if not pic_email:
            u_pic = db.query(User).filter(
                User.chapter_name.ilike(f"%{clean_c}%"),
                User.role.in_([UserRole.CHAPTER_PIC, UserRole.CHAPTER_USER]),
                User.is_approved == True
            ).first()
            pic_email = u_pic.email if u_pic else ""

        matched = False
        reason = ""

        if mode == "CUSTOM_ANNOUNCEMENT":
            matched = True
            base_info = f"Skor {scores['total_score']} pts" + (f" • {len(rev_items)} revisi" if rev_items else "")
            reason = f"Pengumuman / Pesan Kustom ({base_info})"
        elif mode == "REVISION_ONLY" and rev_items:
            matched = True
            reason = f"Ada {len(rev_items)} revisi tertunda ({', '.join(rev_items[:5])})"
        elif mode == "LOW_EFFICIENCY" and scores["total_score"] < 100:
            matched = True
            reason = f"Skor {scores['total_score']} pts (Belum mencapai 100 pts)"
        elif mode == "ALL_PENDING":
            if rev_items or scores["total_score"] < 100:
                matched = True
                reason = f"Skor {scores['total_score']} pts" + (f" • {len(rev_items)} revisi" if rev_items else "")

        if matched:
            recipients.append({
                "chapter_name": chap.name,
                "pic_email": pic_email,
                "has_email": bool(pic_email),
                "total_score": scores["total_score"],
                "revision_count": len(rev_items),
                "reason": reason
            })

    return recipients


@router.get("/reminders/preview")
def preview_reminder_blast(mode: str = "ALL_PENDING", db: Session = Depends(get_db)):
    """Mengembalikan daftar exact chapter & email yang akan dikirimi blast sesuai mode."""
    return _evaluate_blast_recipients(db, mode)


class ReminderBlastPayload(BaseModel):
    mode: str = "ALL_PENDING"
    custom_title: Optional[str] = ""
    custom_message: Optional[str] = ""
    send_email: bool = False
    selected_chapters: Optional[List[str]] = None


@router.post("/reminders/blast")
def send_bulk_reminder_blast(
    payload: ReminderBlastPayload,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Mengirim pengingat massal atau pengumuman kustom (In-App + opsional Email) ke Chapter terpilih."""
    candidates = _evaluate_blast_recipients(db, payload.mode)
    if payload.selected_chapters is not None:
        selected_set = {c.strip().lower() for c in payload.selected_chapters}
        candidates = [c for c in candidates if c["chapter_name"].strip().lower() in selected_set]

    is_announcement = (payload.mode == "CUSTOM_ANNOUNCEMENT")
    clean_title = (payload.custom_title or "").strip()
    clean_msg = (payload.custom_message or "").strip()

    notified_chapters = []
    emailed_count = 0

    for item in candidates:
        if is_announcement:
            notif_title = clean_title or f"Pengumuman Nasional untuk {item['chapter_name']}"
            full_msg = clean_msg or f"Informasi resmi dari National Board untuk {item['chapter_name']}."
            notif_type = "info"
            email_category = "Official Announcement"
            email_subject = f"{notif_title} - {item['chapter_name']}"
            email_code = "ANNOUNCEMENT-2026"
        else:
            notif_title = clean_title or f"Pengingat Nasional: Evaluasi {item['chapter_name']}"
            full_msg = f"{item['reason']}. {clean_msg}".strip()
            notif_type = "deadline"
            email_category = "Official Reminder"
            email_subject = f"Pengingat Progres 100% Efficiency & KPI - {item['chapter_name']}"
            email_code = "REMINDER-2026"

        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=item["chapter_name"],
            notif_type=notif_type,
            title=notif_title,
            message=full_msg,
            link_tab="standards"
        )
        notified_chapters.append(item["chapter_name"])

        if payload.send_email and item["pic_email"]:
            background_tasks.add_task(
                send_ticket_notification_email,
                to_emails=[item["pic_email"]],
                ticket_code=email_code,
                chapter_name=item["chapter_name"],
                sender_name="JCI Indonesia National Evaluator Desk",
                category=email_category,
                subject=email_subject,
                message_text=full_msg,
                is_reply=False
            )
            emailed_count += 1

    record_audit_log(
        db=db,
        action_type="ANNOUNCEMENT_BLAST" if is_announcement else "REMINDER_BLAST",
        target_entity=f"{len(notified_chapters)} Chapters ({payload.mode})",
        details=f"Judul: '{clean_title or '-'}' | In-App: {len(notified_chapters)} chapter, Email: {emailed_count} ({', '.join(notified_chapters) or '-'})",
        user=current_user
    )

    label_jenis = "pengumuman" if is_announcement else "pengingat"
    return {
        "message": f"Berhasil mengirim {len(notified_chapters)} notifikasi in-app dan {emailed_count} email {label_jenis}!",
        "chapters": notified_chapters
    }