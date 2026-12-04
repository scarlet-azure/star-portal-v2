import os
import secrets
from typing import Optional
from pathlib import Path
from fastapi import (
    APIRouter, Depends, HTTPException, Form, File, UploadFile, BackgroundTasks, status
)
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.core.timezone import now_wib_naive
from app.models.models import (
    User, UserRole, NVPAssignment, Chapter, SupportTicket, TicketMessage, AuditLog
)
from app.utils import send_ticket_notification_email
from app.routers.notifications import push_notification
from app.routers.governance import record_audit_log

router = APIRouter()

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
TICKET_UPLOAD_DIR = ROOT_DIR / "uploads" / "tickets"
os.makedirs(TICKET_UPLOAD_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf"}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


def save_ticket_attachment(file: Optional[UploadFile]) -> Optional[str]:
    if not file or not file.filename:
        return None
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Format file tidak didukung. Gunakan gambar (PNG, JPG, WEBP) atau PDF."
        )
    content = file.file.read()
    if len(content) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="Ukuran file maksimal 5 MB.")

    safe_name = f"tkt_{int(now_wib_naive().timestamp())}_{secrets.token_hex(4)}{ext}"
    dest_path = TICKET_UPLOAD_DIR / safe_name
    with open(dest_path, "wb") as f:
        f.write(content)

    return f"/uploads/tickets/{safe_name}"


def get_admin_emails(db: Session) -> list[str]:
    admins = db.query(User).filter(User.role == UserRole.ADMIN).all()
    emails = [a.email for a in admins if a.email]
    extra_admin = os.getenv("ADMIN_NOTIFICATION_EMAIL", "").strip()
    if extra_admin and extra_admin not in emails:
        emails.append(extra_admin)
    return emails


def get_allowed_chapters_for_user(db: Session, user: Optional[User]) -> Optional[list[str]]:
    if not user or user.role in (UserRole.ADMIN, UserRole.NBOD):
        return None

    if user.role == UserRole.NVP:
        rows = db.query(NVPAssignment).filter(NVPAssignment.user_id == user.id).all()
        chaps = [r.chapter_name.replace("JCI ", "").strip().lower() for r in rows if r.chapter_name]
        if not chaps and user.full_name:
            c_rows = db.query(Chapter).filter(Chapter.nvp_name.ilike(f"%{user.full_name.strip()}%")).all()
            chaps = [c.name.replace("JCI ", "").strip().lower() for c in c_rows if c.name]
        return chaps

    if user.chapter_name:
        return [user.chapter_name.replace("JCI ", "").strip().lower()]
    return []


def compute_needs_reply(ticket: SupportTicket, viewer_role: str) -> bool:
    if ticket.status in {"Resolved", "Closed"}:
        return False
    last_role = ticket.messages[-1].sender_role if ticket.messages else ""
    if viewer_role == "ADMIN":
        return ticket.status == "Open" or last_role != "ADMIN"
    if viewer_role == "NBOD":
        return False
    return last_role == "ADMIN"


@router.get("/unread-count")
def get_unread_ticket_count(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    viewer_role = (
        current_user.role.value
        if (current_user and hasattr(current_user.role, "value"))
        else (str(current_user.role) if current_user else "CHAPTER_PIC")
    )

    allowed = get_allowed_chapters_for_user(db, current_user)
    tickets = db.query(SupportTicket).filter(
        SupportTicket.status.notin_(["Resolved", "Closed"])
    ).all()

    if allowed is not None:
        tickets = [
            t for t in tickets
            if t.chapter_name.replace("JCI ", "").strip().lower() in allowed
        ]

    count = sum(1 for t in tickets if compute_needs_reply(t, viewer_role))
    return {"count": count, "viewer_role": viewer_role}


@router.get("")
@router.get("/")
def list_tickets(
    status_filter: Optional[str] = None,
    chapter_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    query = db.query(SupportTicket)
    viewer_role = (
        current_user.role.value
        if (current_user and hasattr(current_user.role, "value"))
        else "CHAPTER_PIC"
    )

    allowed = get_allowed_chapters_for_user(db, current_user)
    if allowed is not None:
        if not allowed:
            return []
        all_tickets = query.order_by(SupportTicket.updated_at.desc()).all()
        tickets = [
            t for t in all_tickets
            if t.chapter_name.replace("JCI ", "").strip().lower() in allowed
        ]
    else:
        tickets = query.order_by(SupportTicket.updated_at.desc()).all()

    if status_filter and status_filter.upper() != "ALL":
        if status_filter.upper() == "NEEDS_REPLY":
            tickets = [t for t in tickets if compute_needs_reply(t, viewer_role)]
        else:
            tickets = [t for t in tickets if t.status.lower() == status_filter.lower()]

    if chapter_filter and chapter_filter.upper() != "ALL":
        clean_f = chapter_filter.replace("JCI ", "").strip().lower()
        tickets = [t for t in tickets if clean_f in t.chapter_name.replace("JCI ", "").strip().lower()]

    return [
        {
            "id": t.id,
            "ticket_code": t.ticket_code,
            "chapter_name": t.chapter_name,
            "category": t.category,
            "subject": t.subject,
            "priority": t.priority,
            "status": t.status,
            "creator_name": t.creator.full_name if t.creator else "Chapter User",
            "creator_email": t.creator.email if t.creator else "-",
            "message_count": len(t.messages),
            "last_sender_role": t.messages[-1].sender_role if t.messages else "",
            "needs_reply": compute_needs_reply(t, viewer_role),
            "created_at": t.created_at,
            "updated_at": t.updated_at
        }
        for t in tickets
    ]


@router.get("/{ticket_id}")
def get_ticket_detail(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Tiket tidak ditemukan.")

    allowed = get_allowed_chapters_for_user(db, current_user)
    if allowed is not None:
        clean_t = ticket.chapter_name.replace("JCI ", "").strip().lower()
        if clean_t not in allowed:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki akses ke tiket chapter ini.")

    logs = db.query(AuditLog).filter(
        AuditLog.action_type == "TICKET_STATUS",
        AuditLog.target_entity.ilike(f"%{ticket.ticket_code}%")
    ).order_by(AuditLog.created_at.asc()).all()

    creator_label = ticket.creator.full_name if ticket.creator else "Chapter PIC"
    status_timeline = [
        {
            "status": "Open",
            "actor": creator_label,
            "note": "Tiket dibuat",
            "timestamp": ticket.created_at
        }
    ]
    for lg in logs:
        status_timeline.append({
            "status": lg.target_entity,
            "actor": getattr(lg, "actor_name", None) or getattr(lg, "user_name", None) or "System / Admin",
            "note": lg.details,
            "timestamp": lg.created_at
        })

    return {
        "id": ticket.id,
        "ticket_code": ticket.ticket_code,
        "chapter_name": ticket.chapter_name,
        "category": ticket.category,
        "subject": ticket.subject,
        "priority": ticket.priority,
        "status": ticket.status,
        "created_at": ticket.created_at,
        "updated_at": ticket.updated_at,
        "status_timeline": status_timeline,
        "messages": [
            {
                "id": m.id,
                "sender_role": m.sender_role,
                "sender_name": m.sender_name,
                "message": m.message,
                "attachment_url": m.attachment_url,
                "created_at": m.created_at
            }
            for m in ticket.messages
        ]
    }


@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_ticket(
    background_tasks: BackgroundTasks,
    chapter_name: str = Form(...),
    category: str = Form("Scoring Dispute"),
    subject: str = Form(...),
    priority: str = Form("Normal"),
    message: str = Form(...),
    sender_email: str = Form(""),
    attachment: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    user = current_user
    if not user and sender_email:
        user = db.query(User).filter(User.email == sender_email.strip()).first()
    if not user:
        user = db.query(User).first()
    if not user:
        raise HTTPException(status_code=401, detail="Sesi pengguna tidak ditemukan.")

    attachment_url = save_ticket_attachment(attachment)

    now_dt = now_wib_naive()
    count_today = db.query(SupportTicket).count() + 1
    ticket_code = f"TKT-{now_dt.year}-{count_today:03d}-{secrets.randbelow(90)+10}"

    new_ticket = SupportTicket(
        ticket_code=ticket_code,
        chapter_name=chapter_name.strip(),
        created_by_id=user.id,
        category=category.strip(),
        subject=subject.strip(),
        priority=priority.strip(),
        status="Open",
        created_at=now_dt,
        updated_at=now_dt
    )
    db.add(new_ticket)
    db.flush()

    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    first_msg = TicketMessage(
        ticket_id=new_ticket.id,
        sender_id=user.id,
        sender_role=role_str,
        sender_name=user.full_name or user.email,
        message=message.strip(),
        attachment_url=attachment_url,
        created_at=now_dt
    )
    db.add(first_msg)
    db.commit()
    db.refresh(new_ticket)

    push_notification(
        db=db,
        target_role="ADMIN",
        chapter_name=new_ticket.chapter_name,
        notif_type="ticket",
        title=f"Tiket Baru ({new_ticket.ticket_code}) - {new_ticket.chapter_name}",
        message=f"[{new_ticket.category}] {new_ticket.subject}",
        link_tab="tickets"
    )

    admin_emails = get_admin_emails(db)
    if admin_emails:
        background_tasks.add_task(
            send_ticket_notification_email,
            to_emails=admin_emails,
            ticket_code=new_ticket.ticket_code,
            chapter_name=new_ticket.chapter_name,
            sender_name=f"{user.full_name} ({role_str})",
            category=new_ticket.category,
            subject=new_ticket.subject,
            message_text=message.strip(),
            is_reply=False
        )

    return {
        "message": f"Tiket {new_ticket.ticket_code} berhasil dibuat dan notifikasi telah dikirim ke National Admin!",
        "ticket_id": new_ticket.id,
        "ticket_code": new_ticket.ticket_code
    }


@router.post("/{ticket_id}/reply")
async def reply_ticket(
    ticket_id: int,
    background_tasks: BackgroundTasks,
    message: str = Form(...),
    new_status: Optional[str] = Form(None),
    sender_email: str = Form(""),
    attachment: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Tiket tidak ditemukan.")

    if ticket.status == "Closed":
        raise HTTPException(
            status_code=400,
            detail="Tiket ini sudah berstatus Closed dan tidak dapat dibalas lagi."
        )

    user = current_user
    if not user and sender_email:
        user = db.query(User).filter(User.email == sender_email.strip()).first()
    if not user:
        raise HTTPException(status_code=401, detail="Sesi pengguna tidak ditemukan.")

    attachment_url = save_ticket_attachment(attachment)
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    now_dt = now_wib_naive()

    reply_msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=user.id,
        sender_role=role_str,
        sender_name=user.full_name or user.email,
        message=message.strip(),
        attachment_url=attachment_url,
        created_at=now_dt
    )
    db.add(reply_msg)

    old_status = ticket.status
    if new_status:
        ticket.status = new_status.strip()
    elif role_str == "ADMIN" and ticket.status == "Open":
        ticket.status = "In Progress"
    elif role_str != "ADMIN" and ticket.status == "Resolved":
        ticket.status = "Open"

    ticket.updated_at = now_dt
    db.commit()

    if ticket.status != old_status:
        record_audit_log(
            db=db,
            action_type="TICKET_STATUS",
            target_entity=f"{ticket.ticket_code} ({ticket.chapter_name})",
            details=f"Status tiket berubah otomatis dari '{old_status}' ke '{ticket.status}' saat balasan dikirim.",
            user=user
        )

    if role_str == "ADMIN":
        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=ticket.chapter_name,
            notif_type="ticket",
            title=f"Balasan Evaluator pada {ticket.ticket_code}",
            message=message.strip()[:140],
            link_tab="tickets"
        )
    else:
        push_notification(
            db=db,
            target_role="ADMIN",
            chapter_name=ticket.chapter_name,
            notif_type="ticket",
            title=f"Balasan Tiket {ticket.ticket_code} dari {ticket.chapter_name}",
            message=message.strip()[:140],
            link_tab="tickets"
        )
        admin_emails = get_admin_emails(db)
        if admin_emails:
            background_tasks.add_task(
                send_ticket_notification_email,
                to_emails=admin_emails,
                ticket_code=ticket.ticket_code,
                chapter_name=ticket.chapter_name,
                sender_name=f"{user.full_name} ({role_str})",
                category=ticket.category,
                subject=ticket.subject,
                message_text=message.strip(),
                is_reply=True
            )

    return {"message": "Balasan berhasil dikirim!", "status": ticket.status}


@router.put("/{ticket_id}/status")
def update_ticket_status(
    ticket_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Tiket tidak ditemukan.")

    status_val = (payload.get("status") or "").strip()
    if status_val not in {"Open", "In Progress", "Resolved", "Closed"}:
        raise HTTPException(status_code=400, detail="Status tiket tidak valid.")

    old_status = ticket.status
    ticket.status = status_val
    ticket.updated_at = now_wib_naive()
    db.commit()

    record_audit_log(
        db=db,
        action_type="TICKET_STATUS",
        target_entity=f"{ticket.ticket_code} ({ticket.chapter_name})",
        details=f"Status tiket diubah dari '{old_status}' menjadi '{status_val}'.",
        user=current_user
    )

    if status_val in {"Resolved", "Closed"} and ticket.chapter_name:
        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=ticket.chapter_name,
            notif_type="ticket",
            title=f"Tiket {ticket.ticket_code} — Status: {status_val}",
            message=f"Status tiket '{ticket.subject}' telah diperbarui menjadi {status_val}.",
            link_tab="tickets"
        )

    return {
        "message": f"Status tiket {ticket.ticket_code} diubah menjadi {status_val}.",
        "updated_at": ticket.updated_at
    }