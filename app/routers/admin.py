import os
import shutil
from typing import List, Optional
from datetime import datetime
from pathlib import Path
from pydantic import BaseModel, EmailStr
from fastapi import APIRouter, Depends, Form, File, UploadFile, HTTPException, status, Request, Body
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional, hash_password
from app.core.timezone import now_wib_naive
from app.models.models import (
    User, UserRole, NVPAssignment, Submission, Standard, AnnualArchive,
    Chapter, HandbookReference, KPISubmission
)
from app.schemas.schemas import (
    UserResponse,
    StandardCreate,
    StandardUpdate,
    StandardResponse,
    SubmissionReview,
    SubmissionResponse,
)
from app.utils import calculate_chapter_scores
from app.routers.notifications import push_notification
from app.routers.governance import record_audit_log

router = APIRouter()

SUPERADMIN_EMAIL = "danielsetiawan22@gmail.com"

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent

UPLOAD_DIR = ROOT_DIR / "uploads" / "handbooks"
os.makedirs(UPLOAD_DIR, exist_ok=True)


class CreateAdminRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str


def _is_protected_admin_user(user: User) -> bool:
    email_norm = (user.email or "").strip().lower()
    return user.role == UserRole.ADMIN or email_norm == SUPERADMIN_EMAIL


def _notify_user_access_change(db: Session, user: User, approved: bool):
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    chap_target = user.chapter_name if role_val in {"CHAPTER_PIC", "CHAPTER_USER"} else None
    target_role = "CHAPTER" if chap_target else role_val

    if approved:
        push_notification(
            db=db,
            target_role=target_role,
            chapter_name=chap_target,
            notif_type="approved",
            title=f"Akun {role_val} Aktif: {user.full_name}",
            message=f"Akses akun {user.email} ({role_val}) telah disetujui dan diaktifkan oleh National Admin.",
            link_tab="dashboard"
        )
    else:
        push_notification(
            db=db,
            target_role=target_role,
            chapter_name=chap_target,
            notif_type="revision",
            title=f"Akses Akun Ditangguhkan: {user.full_name}",
            message=f"Akses akun {user.email} ({role_val}) sementara dinonaktifkan oleh National Admin.",
            link_tab="dashboard"
        )


# ==========================================
# 1. USER MANAGEMENT (LIST / CREATE ADMIN / APPROVE / REJECT / STATUS / DELETE)
# ==========================================

@router.get("/users")
def list_all_users(
    role: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(User)
    if role and role.upper() != "ALL":
        try:
            role_enum = UserRole(role.upper())
            query = query.filter(User.role == role_enum)
        except ValueError:
            pass

    users = query.order_by(User.id.desc()).all()
    if search and search.strip():
        q = search.strip().lower()
        users = [
            u for u in users
            if q in (u.full_name or "").lower()
            or q in (u.email or "").lower()
            or q in (u.chapter_name or "").lower()
        ]

    output = []
    for u in users:
        role_val = u.role.value if hasattr(u.role, "value") else str(u.role)
        assigned = [a.chapter_name for a in u.nvp_assignments] if u.nvp_assignments else []
        output.append({
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": role_val,
            "chapter_name": ", ".join(assigned) if (role_val == "NVP" and assigned) else (u.chapter_name or "-"),
            "assigned_chapters": assigned,
            "is_approved": bool(u.is_approved)
        })
    return output


@router.post("/users/create-admin", status_code=status.HTTP_201_CREATED)
def create_co_admin(
    payload: CreateAdminRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    email_norm = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=400, detail="Nama lengkap wajib diisi.")
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password minimal 6 karakter.")

    existing = db.query(User).filter(User.email.ilike(email_norm)).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email sudah terdaftar di sistem.")

    new_admin = User(
        full_name=full_name,
        email=email_norm,
        username=email_norm,
        hashed_password=hash_password(payload.password),
        role=UserRole.ADMIN,
        chapter_name="National",
        is_approved=True
    )
    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)

    record_audit_log(
        db=db,
        action_type="ADMIN_CREATED",
        target_entity=f"{new_admin.full_name} (ADMIN)",
        details=f"Akun ADMIN baru dibuat: {new_admin.email}.",
        user=current_user
    )

    return {
        "message": f"Akun Admin '{new_admin.full_name}' ({new_admin.email}) berhasil dibuat dan aktif.",
        "user": {
            "id": new_admin.id,
            "full_name": new_admin.full_name,
            "email": new_admin.email,
            "role": "ADMIN",
            "chapter_name": new_admin.chapter_name,
            "is_approved": True
        }
    }


@router.patch("/users/{user_id}/status")
def set_user_approval_status(
    user_id: int,
    is_approved: bool,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User tidak ditemukan.")
    if _is_protected_admin_user(user):
        raise HTTPException(status_code=403, detail="Akun Admin & Superadmin tidak dapat diubah status aksesnya.")

    user.is_approved = bool(is_approved)
    db.commit()

    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    record_audit_log(
        db=db,
        action_type="USER_ACCESS_UPDATED",
        target_entity=f"{user.full_name} ({role_val})",
        details=f"Status akses akun {user.email} diubah menjadi {'APPROVED' if user.is_approved else 'REVOKED/PENDING'}.",
        user=current_user
    )
    _notify_user_access_change(db, user, user.is_approved)

    return {
        "message": f"Akses akun {user.full_name} ({role_val}) kini {'Aktif / Disetujui' if user.is_approved else 'Dicabut / Pending'}."
    }


@router.delete("/users/{user_id}")
def delete_user_account(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User tidak ditemukan.")
    if _is_protected_admin_user(user):
        raise HTTPException(status_code=403, detail="Akun Admin tidak dapat saling menghapus dan Superadmin tidak dapat dihapus.")

    u_name = user.full_name
    u_email = user.email
    u_role = user.role.value if hasattr(user.role, "value") else str(user.role)

    db.delete(user)
    db.commit()

    record_audit_log(
        db=db,
        action_type="USER_DELETED",
        target_entity=f"{u_name} ({u_role})",
        details=f"Menghapus akun {u_email} ({u_role}).",
        user=current_user
    )

    return {"message": f"Akun {u_name} ({u_email}) berhasil dihapus."}


@router.get("/pending-users", response_model=List[UserResponse])
def get_pending_users(db: Session = Depends(get_db)):
    users = db.query(User).filter(
        User.role.in_([UserRole.CHAPTER_USER, UserRole.CHAPTER_PIC, UserRole.NVP, UserRole.NBOD]),
        User.is_approved == False
    ).all()

    results = []
    for u in users:
        assigned = [a.chapter_name for a in u.nvp_assignments] if u.nvp_assignments else []
        results.append(
            UserResponse(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                role=u.role,
                chapter_name=", ".join(assigned) if (u.role == UserRole.NVP and assigned) else u.chapter_name,
                assigned_chapters=assigned
            )
        )
    return results


@router.put("/approve-user/{user_id}")
def approve_user(user_id: int, action: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User tidak ditemukan.")

    if action.lower() == "approve":
        user.is_approved = True

        if user.role == UserRole.NVP:
            assignments = db.query(NVPAssignment).filter(NVPAssignment.user_id == user.id).all()
            assigned_names = []
            for a in assignments:
                assigned_names.append(a.chapter_name)
                clean_c = a.chapter_name.replace("JCI ", "").strip()
                chap = db.query(Chapter).filter(Chapter.name.ilike(f"%{clean_c}%")).first()
                if chap:
                    chap.nvp_name = user.full_name
            db.commit()
            _notify_user_access_change(db, user, True)
            ch_label = ", ".join(assigned_names) if assigned_names else (user.chapter_name or "-")
            return {"message": f"User {user.full_name} berhasil disetujui sebagai NVP untuk: {ch_label}."}
        elif user.role == UserRole.NBOD:
            db.commit()
            _notify_user_access_change(db, user, True)
            return {"message": f"User {user.full_name} berhasil disetujui sebagai NBOD (Read-Only All Chapters)."}
        else:
            user.role = UserRole.CHAPTER_PIC
            if user.chapter_name:
                clean_c = user.chapter_name.replace("JCI ", "").strip()
                chap = db.query(Chapter).filter(Chapter.name.ilike(f"%{clean_c}%")).first()
                if chap:
                    chap.pic_email = user.email
            db.commit()
            _notify_user_access_change(db, user, True)
            return {"message": f"User {user.full_name} berhasil disetujui sebagai PIC {user.chapter_name}."}

    elif action.lower() == "reject":
        db.delete(user)
        db.commit()
        return {"message": f"Pendaftaran {user.full_name} ditolak dan akun dihapus."}
    else:
        raise HTTPException(status_code=400, detail="Action tidak valid. Gunakan 'approve' atau 'reject'.")


# ==========================================
# 2. SUBMISSION AUDIT & VERIFICATION
# ==========================================

@router.put("/verify/{submission_id}", response_model=SubmissionResponse)
def verify_submission(
    submission_id: int,
    payload: SubmissionReview,
    db: Session = Depends(get_db)
):
    """Verifikasi, berikan nilai, dan catatan evaluasi untuk submission + kirim notifikasi ke Chapter."""
    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission tidak ditemukan.")

    sub.status = payload.status
    sub.score_earned = payload.score_earned
    sub.evaluator_notes = payload.evaluator_notes
    sub.evaluated_at = now_wib_naive()

    db.commit()
    db.refresh(sub)

    status_str = sub.status.value if hasattr(sub.status, "value") else str(sub.status)
    status_lower = status_str.lower()

    record_audit_log(
        db=db,
        action_type="SCORE_UPDATE",
        target_entity=f"{sub.chapter_name} - {sub.standard_id}",
        details=f"Status diubah ke '{status_str}' dengan skor {sub.score_earned} pts. Catatan: {sub.evaluator_notes or '-'}"
    )

    if status_lower == "approved":
        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=sub.chapter_name,
            notif_type="approved",
            title=f"Bukti Disetujui: {sub.standard_id} (+{sub.score_earned or 0} pts)",
            message=sub.evaluator_notes or f"Pengajuan '{sub.title}' telah diverifikasi dan disetujui oleh Evaluator Desk.",
            link_tab="standards"
        )
    elif status_lower in {"rejected", "revision requested", "needs revision"}:
        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=sub.chapter_name,
            notif_type="revision",
            title=f"{status_str}: {sub.standard_id} ({sub.title})",
            message=sub.evaluator_notes or "Silakan periksa catatan evaluator dan unggah ulang perbaikan bukti.",
            link_tab="standards"
        )

    return sub


# ==========================================
# 3. STANDARDS MANAGEMENT (CRUD)
# ==========================================

@router.post("/standards", response_model=StandardResponse, status_code=status.HTTP_201_CREATED)
def create_standard(std: StandardCreate, db: Session = Depends(get_db)):
    existing = db.query(Standard).filter(Standard.id == std.id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Standard ID sudah terdaftar.")

    new_std = Standard(**std.model_dump())
    db.add(new_std)
    db.commit()
    db.refresh(new_std)
    return new_std


@router.put("/standards/{std_id}", response_model=StandardResponse)
def update_standard(std_id: str, std: StandardUpdate, db: Session = Depends(get_db)):
    existing = db.query(Standard).filter(Standard.id == std_id).first()
    if not existing:
        raise HTTPException(status_code=404, detail="Standard tidak ditemukan.")

    update_data = std.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(existing, key, value)

    db.commit()

    record_audit_log(
        db=db,
        action_type="DEADLINE_CHANGE",
        target_entity=f"Standard {std_id}",
        details=f"Kriteria diperbarui (Deadline WIB: {existing.deadline}, Max Score: {existing.max_score}, Status: {existing.active_status})"
    )
    db.refresh(existing)
    return existing


@router.delete("/standards/{std_id}")
def delete_standard(std_id: str, db: Session = Depends(get_db)):
    std = db.query(Standard).filter(Standard.id == std_id).first()
    if not std:
        raise HTTPException(status_code=404, detail="Standard tidak ditemukan.")

    db.query(Submission).filter(Submission.standard_id == std_id).delete()
    db.delete(std)
    db.commit()
    return {"message": f"Standard {std_id} dan seluruh submission terkait berhasil dihapus."}


# ==========================================
# 4. ANNUAL ARCHIVE, ISOLATED ACCESS & ROLLOVER
# ==========================================

@router.get("/archives/{chapter_name}")
def get_chapter_archives(
    chapter_name: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    target_chapter = chapter_name

    if current_user and current_user.role not in (UserRole.ADMIN, UserRole.NBOD):
        clean_req_chap = chapter_name.replace("JCI ", "").strip().lower()

        if current_user.role == UserRole.NVP:
            allowed = [a.chapter_name.replace("JCI ", "").strip().lower() for a in current_user.nvp_assignments]
            if not allowed and current_user.full_name:
                chaps = db.query(Chapter).filter(Chapter.nvp_name.ilike(f"%{current_user.full_name.strip()}%")).all()
                allowed = [c.name.replace("JCI ", "").strip().lower() for c in chaps if c.name]

            if clean_req_chap not in allowed:
                raise HTTPException(
                    status_code=403,
                    detail=f"Akses ditolak: Chapter {chapter_name} tidak termasuk dalam daftar binaan NVP Anda."
                )
        else:
            if not current_user.chapter_name:
                raise HTTPException(status_code=403, detail="Akun Anda tidak terhubung ke Chapter mana pun.")

            clean_user_chap = current_user.chapter_name.replace("JCI ", "").strip().lower()
            if clean_user_chap != clean_req_chap:
                raise HTTPException(
                    status_code=403,
                    detail=f"Akses ditolak: Anda hanya diizinkan melihat arsip milik {current_user.chapter_name}."
                )
            target_chapter = current_user.chapter_name

    clean_chap = target_chapter.replace("JCI ", "").strip()
    archives = db.query(AnnualArchive).filter(
        AnnualArchive.chapter_name.ilike(f"%{clean_chap}%")
    ).order_by(AnnualArchive.year.desc()).all()

    return archives or []


@router.post("/archive-year/{year}")
def archive_annual_cycle(
    year: int,
    payload: dict = Body(default={}),
    db: Session = Depends(get_db)
):
    chapters = db.query(Chapter).all()
    if not chapters:
        chapter_names = db.query(User.chapter_name).distinct().all()
        chapter_list = [c[0] for c in chapter_names if c[0]]
    else:
        chapter_list = [c.name for c in chapters]

    reset_pic_accounts = payload.get("reset_pic_accounts", True) if isinstance(payload, dict) else True
    new_pics_map = payload.get("new_pics", {}) if isinstance(payload, dict) else {}

    archived_count = 0

    for chap_name in chapter_list:
        clean_chap = chap_name.replace("JCI ", "").strip()
        scores = calculate_chapter_scores(db, chap_name)

        chap_obj = db.query(Chapter).filter(Chapter.name.ilike(f"%{clean_chap}%")).first()
        pic_users = db.query(User).filter(
            User.chapter_name.ilike(f"%{clean_chap}%"),
            User.role.in_([UserRole.CHAPTER_PIC, UserRole.CHAPTER_USER])
        ).all()

        pic_snapshot = {
            "nvp_name": getattr(chap_obj, "nvp_name", "Unassigned") if chap_obj else "Unassigned",
            "pic_email": getattr(chap_obj, "pic_email", "-") if chap_obj else "-",
            "pic_names": [u.full_name for u in pic_users],
            "archived_at": now_wib_naive().strftime("%Y-%m-%d %H:%M WIB")
        }

        chap_subs = db.query(Submission).filter(
            Submission.chapter_name.ilike(f"%{clean_chap}%")
        ).all()

        submissions_snapshot = [
            {
                "standard_id": s.standard_id,
                "title": s.title,
                "description": s.description,
                "url": s.url,
                "file": s.file,
                "status": s.status.value if hasattr(s.status, "value") else str(s.status),
                "score_earned": s.score_earned,
                "evaluator_notes": s.evaluator_notes,
                "submitted_at": s.submitted_at.strftime("%Y-%m-%d") if s.submitted_at else "-"
            }
            for s in chap_subs
        ]

        kpi_sub = db.query(KPISubmission).filter(
            KPISubmission.chapter_name.ilike(f"%{clean_chap}%"),
            KPISubmission.year == year
        ).first()

        kpi_snapshot = None
        if kpi_sub:
            kpi_snapshot = {
                "evaluator_score": kpi_sub.evaluator_score,
                "status": kpi_sub.status,
                "evaluator_feedback": kpi_sub.evaluator_feedback,
                "form_data": kpi_sub.membership_data,
                "submitted_at": kpi_sub.submitted_at.strftime("%Y-%m-%d") if kpi_sub.submitted_at else "-"
            }

        full_archive_payload = {
            "star_breakdown": scores.get("breakdown", {}),
            "pic_info": pic_snapshot,
            "submissions": submissions_snapshot,
            "kpi": kpi_snapshot
        }

        existing_archive = db.query(AnnualArchive).filter(
            AnnualArchive.year == year,
            AnnualArchive.chapter_name == chap_name
        ).first()

        if existing_archive:
            existing_archive.total_score = scores["total_score"]
            existing_archive.qualified_stars = scores["qualified_stars"]
            existing_archive.efficiency_band = scores["efficiency_band"]
            existing_archive.breakdown_json = full_archive_payload
        else:
            archive = AnnualArchive(
                year=year,
                chapter_name=chap_name,
                total_score=scores["total_score"],
                qualified_stars=scores["qualified_stars"],
                efficiency_band=scores["efficiency_band"],
                breakdown_json=full_archive_payload
            )
            db.add(archive)

        if chap_obj:
            if chap_name in new_pics_map:
                chap_obj.pic_email = new_pics_map[chap_name].get("pic_email", "")
                chap_obj.nvp_name = new_pics_map[chap_name].get("nvp_name", chap_obj.nvp_name)
            elif reset_pic_accounts:
                chap_obj.pic_email = ""

        archived_count += 1

    db.query(Submission).delete()
    db.query(KPISubmission).filter(KPISubmission.year == year).delete()

    if reset_pic_accounts:
        db.query(User).filter(
            User.role.in_([UserRole.CHAPTER_PIC, UserRole.CHAPTER_USER])
        ).update({User.is_approved: False}, synchronize_session=False)

    db.commit()

    record_audit_log(
        db=db,
        action_type="ROLLOVER",
        target_entity=f"Siklus Tahun {year}",
        details=f"Finalisasi arsip {archived_count} Chapter & reset PIC accounts={reset_pic_accounts}"
    )

    return {
        "message": f"Siklus tahun {year} untuk {archived_count} Chapter berhasil difinalisasi & diarsipkan! Workspace siap untuk tahun {year + 1} dengan PIC baru."
    }


# ==========================================
# 5. HANDBOOK & REFERENCE (SINGLE & MULTI-UPLOAD)
# ==========================================

@router.get("/handbooks")
def get_admin_handbooks(db: Session = Depends(get_db)):
    return db.query(HandbookReference).order_by(HandbookReference.uploaded_at.desc()).all()


@router.post("/handbooks", status_code=status.HTTP_201_CREATED)
async def create_handbook(
    title: str = Form(...),
    category: str = Form("Handbook"),
    description: str = Form(""),
    file_url: str = Form(""),
    file: UploadFile = File(None),
    db: Session = Depends(get_db)
):
    final_url = file_url

    if file and file.filename:
        safe_name = file.filename.replace(" ", "_")
        file_filename = f"{int(now_wib_naive().timestamp())}_{safe_name}"
        file_path = os.path.join(UPLOAD_DIR, file_filename)

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        final_url = f"/uploads/handbooks/{file_filename}"

    if not final_url:
        raise HTTPException(
            status_code=400,
            detail="Harus menyertakan unggahan berkas atau tautan URL."
        )

    new_doc = HandbookReference(
        title=title,
        category=category,
        description=description,
        file_url=final_url
    )
    db.add(new_doc)
    db.commit()
    db.refresh(new_doc)

    push_notification(
        db=db,
        target_role="CHAPTER",
        chapter_name=None,
        notif_type="info",
        title=f"Dokumen Baru ({category}): {title}",
        message=description.strip() or f"Dokumen resmi '{title}' telah ditambahkan ke menu Reference.",
        link_tab="reference"
    )

    return {"message": "Dokumen berhasil disimpan", "data": new_doc}


@router.post("/handbooks/multi-upload", status_code=status.HTTP_201_CREATED)
async def multi_upload_handbooks(
    files: List[UploadFile] = File(...),
    category: str = Form("Handbook"),
    description: str = Form(""),
    db: Session = Depends(get_db)
):
    if not files:
        raise HTTPException(status_code=400, detail="Minimal pilih 1 file untuk diunggah.")

    created_items = []
    ts = int(now_wib_naive().timestamp())

    for idx, f in enumerate(files):
        if not f.filename:
            continue
        safe_name = f.filename.replace(" ", "_")
        file_filename = f"{ts}_{idx}_{safe_name}"
        dest = os.path.join(UPLOAD_DIR, file_filename)

        with open(dest, "wb") as buffer:
            shutil.copyfileobj(f.file, buffer)

        clean_title = os.path.splitext(f.filename)[0].replace("_", " ").replace("-", " ").strip()
        item = HandbookReference(
            title=clean_title,
            description=description.strip() or f"Dokumen resmi {category} ({f.filename})",
            file_url=f"/uploads/handbooks/{file_filename}",
            category=category,
            uploaded_at=now_wib_naive()
        )
        db.add(item)
        created_items.append(clean_title)

    db.commit()

    if created_items:
        preview_names = ", ".join(created_items[:3]) + ("..." if len(created_items) > 3 else "")
        push_notification(
            db=db,
            target_role="CHAPTER",
            chapter_name=None,
            notif_type="info",
            title=f"{len(created_items)} Dokumen Baru di {category}",
            message=f"Dokumen baru ditambahkan ke Reference: {preview_names}",
            link_tab="reference"
        )

    return {
        "message": f"Berhasil mengunggah {len(created_items)} file ke Handbook & Reference!",
        "files": created_items
    }


@router.delete("/handbooks/{doc_id}")
def delete_handbook(doc_id: int, db: Session = Depends(get_db)):
    doc = db.query(HandbookReference).filter(HandbookReference.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Dokumen tidak ditemukan.")

    if doc.file_url and doc.file_url.startswith("/uploads/handbooks/"):
        filename = doc.file_url.replace("/uploads/handbooks/", "")
        local_path = os.path.join(UPLOAD_DIR, filename)
        if os.path.exists(local_path):
            try:
                os.remove(local_path)
            except Exception as e:
                print(f"Warning: gagal menghapus file fisik {local_path}: {e}")

    db.delete(doc)
    db.commit()
    return {"message": "Handbook berhasil dihapus."}