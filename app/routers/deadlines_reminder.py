from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.core.timezone import now_wib
from app.models.models import (
    Standard, Submission, Chapter, User, UserRole, AuditLog
)
from app.routers.notifications import push_notification
from app.routers.governance import record_audit_log

router = APIRouter(prefix="/admin/reminders", tags=["Deadline Reminders"])

MILESTONE_DAYS = {7, 2}


def _parse_deadline_date(raw_deadline: Optional[str]) -> Optional[date]:
    if not raw_deadline:
        return None
    s = str(raw_deadline).strip()[:10]
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        return None


def _normalize_chap_key(name: Optional[str]) -> str:
    return (name or "").replace("JCI ", "").strip().lower()


def _already_sent_today(db: Session, marker: str) -> bool:
    existing = db.query(AuditLog).filter(
        AuditLog.action_type == "DEADLINE_REMINDER",
        AuditLog.target_entity == marker
    ).first()
    return existing is not None


def _evaluate_reminders(db: Session, dry_run: bool = False, current_user: Optional[User] = None):
    today_wib = now_wib().date()
    today_str = today_wib.strftime("%Y-%m-%d")

    standards = db.query(Standard).all()
    chapters = db.query(Chapter).all()
    chapter_names = [c.name for c in chapters if c.name]

    if not chapter_names:
        rows = db.query(Submission.chapter_name).distinct().all()
        chapter_names = [r[0] for r in rows if r[0]]

    all_subs = db.query(Submission).all()
    subs_by_chap_std = {}
    for sub in all_subs:
        ckey = _normalize_chap_key(sub.chapter_name)
        skey = str(sub.standard_id).strip()
        subs_by_chap_std[(ckey, skey)] = sub

    queued_or_sent = []
    skipped_duplicates = 0

    for std in standards:
        active_flag = getattr(std, "active_status", True)
        if active_flag is False or str(active_flag).lower() in {"inactive", "false", "0", "closed"}:
            continue

        d_date = _parse_deadline_date(getattr(std, "deadline", None))
        if not d_date:
            continue

        days_left = (d_date - today_wib).days
        if days_left not in MILESTONE_DAYS:
            continue

        std_id = str(std.id)
        std_title = getattr(std, "name", None) or getattr(std, "title", None) or std_id
        deadline_str = d_date.strftime("%d %b %Y")

        for chap_name in chapter_names:
            ckey = _normalize_chap_key(chap_name)
            sub = subs_by_chap_std.get((ckey, std_id))

            status_val = ""
            if sub:
                status_val = (sub.status.value if hasattr(sub.status, "value") else str(sub.status)).lower()

            # Lewati jika sudah Approved atau sedang menunggu verifikasi (Submitted / Under Review / Pending)
            if status_val in {"approved", "submitted", "pending", "pending review", "under review"}:
                continue

            marker = f"{chap_name}|{std_id}|H-{days_left}|{today_str}"
            if _already_sent_today(db, marker):
                skipped_duplicates += 1
                continue

            reason_label = "Perlu Revisi" if "revis" in status_val or "reject" in status_val else "Belum Disubmit"
            notif_title = f"Pengingat H-{days_left} Deadline (WIB): {std_id}"
            notif_msg = (
                f"Batas waktu standar '{std_title}' ({chap_name}, status: {reason_label}) "
                f"akan berakhir pada {deadline_str} (H-{days_left} hari lagi, waktu WIB)."
            )

            if not dry_run:
                push_notification(
                    db=db,
                    target_role="CHAPTER",
                    chapter_name=chap_name,
                    notif_type="revision" if days_left <= 2 else "info",
                    title=notif_title,
                    message=notif_msg,
                    link_tab="standards"
                )
                record_audit_log(
                    db=db,
                    action_type="DEADLINE_REMINDER",
                    target_entity=marker,
                    details=notif_msg,
                    user=current_user
                )

            queued_or_sent.append({
                "chapter_name": chap_name,
                "standard_id": std_id,
                "standard_name": std_title,
                "deadline": d_date.isoformat(),
                "days_left": days_left,
                "reason": reason_label
            })

    if not dry_run and queued_or_sent:
        db.commit()

    return {
        "date_wib": today_str,
        "dry_run": dry_run,
        "count": len(queued_or_sent),
        "skipped_duplicates": skipped_duplicates,
        "items": queued_or_sent
    }


@router.get("/preview")
def preview_deadline_reminders(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    if current_user and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Hanya Admin yang dapat mengakses pratinjau pengingat deadline.")
    return _evaluate_reminders(db=db, dry_run=True, current_user=current_user)


@router.post("/run-deadlines")
def run_deadline_reminders(
    force_test: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    if current_user and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Hanya Admin yang dapat menjalankan pengingat deadline.")
    result = _evaluate_reminders(db=db, dry_run=False, current_user=current_user)
    if force_test and result["count"] == 0:
        result["note"] = "Tidak ada standar aktif dengan sisa tepat H-7 atau H-2 hari dari tanggal WIB hari ini."
    return {
        "message": f"Proses pengingat deadline WIB selesai ({result['count']} notifikasi dikirim).",
        **result
    }