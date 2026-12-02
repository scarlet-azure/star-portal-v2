import os
import json
from datetime import datetime, timezone, timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, Form, File, UploadFile, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import Submission, SubmissionStatus, Standard
from app.routers.notifications import push_notification

router = APIRouter()
UPLOAD_DIR = "uploads/submissions"
os.makedirs(UPLOAD_DIR, exist_ok=True)

WIB = timezone(timedelta(hours=7))


def is_deadline_passed(deadline_str: Optional[str]) -> bool:
    if not deadline_str:
        return False
    clean_str = str(deadline_str).strip()
    if not clean_str:
        return False

    try:
        if len(clean_str) == 10:
            dt = datetime.strptime(clean_str, "%Y-%m-%d").replace(
                hour=23, minute=59, second=59, tzinfo=WIB
            )
        else:
            dt = datetime.fromisoformat(clean_str.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=WIB)
        now_wib = datetime.now(WIB)
        return now_wib > dt
    except Exception:
        return False


@router.get("/{chapter_name}")
def get_chapter_submissions(chapter_name: str, db: Session = Depends(get_db)):
    return db.query(Submission).filter(
        Submission.chapter_name.ilike(chapter_name)
    ).all()


@router.post("/")
async def create_or_update_submission(
    standard_id: str = Form(...),
    chapter_name: str = Form("JCI Jakarta"),
    title: str = Form(...),
    description: str = Form(...),
    evidence_url: Optional[str] = Form(None),
    keep_existing_files: Optional[str] = Form(None),
    is_admin_override: Optional[bool] = Form(False),
    files: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db)
):
    standard = db.query(Standard).filter(Standard.id == standard_id).first()
    if not standard:
        raise HTTPException(status_code=404, detail="Kriteria Standard tidak ditemukan.")

    if not is_admin_override and is_deadline_passed(standard.deadline):
        raise HTTPException(
            status_code=403,
            detail=f"Batas waktu pengumpulan ({standard.deadline}) telah berakhir. Submission terkunci."
        )

    existing = db.query(Submission).filter(
        Submission.standard_id == standard_id,
        Submission.chapter_name.ilike(chapter_name)
    ).first()

    cleaned_urls = []
    if evidence_url:
        raw_u = evidence_url.strip()
        if raw_u.startswith("["):
            try:
                parsed_list = json.loads(raw_u)
                for u in parsed_list:
                    u_str = str(u).strip()
                    if u_str:
                        if not u_str.lower().startswith(("http://", "https://", "ftp://")):
                            u_str = "https://" + u_str
                        cleaned_urls.append(u_str)
            except Exception:
                pass
        else:
            for u in raw_u.split(","):
                u_str = u.strip()
                if u_str:
                    if not u_str.lower().startswith(("http://", "https://", "ftp://")):
                        u_str = "https://" + u_str
                    cleaned_urls.append(u_str)

    combined_urls_str = json.dumps(cleaned_urls) if cleaned_urls else None

    saved_paths = []
    if keep_existing_files is not None:
        try:
            parsed_keep = json.loads(keep_existing_files)
            if isinstance(parsed_keep, list):
                saved_paths = [str(p) for p in parsed_keep if p]
        except Exception:
            pass
    elif existing and existing.file:
        if existing.file.startswith("["):
            try:
                saved_paths = json.loads(existing.file)
            except Exception:
                saved_paths = [existing.file]
        else:
            saved_paths = [existing.file]

    for file in files:
        if file and file.filename:
            safe_name = f"{int(datetime.now().timestamp())}_{file.filename.replace(' ', '_')}"
            file_path = os.path.join(UPLOAD_DIR, safe_name)
            with open(file_path, "wb") as f:
                f.write(await file.read())
            saved_paths.append(file_path)

    combined_files_str = json.dumps(saved_paths) if saved_paths else None

    if existing:
        existing.title = title
        existing.description = description
        existing.url = combined_urls_str
        existing.file = combined_files_str
        existing.status = SubmissionStatus.PENDING
        existing.submitted_at = datetime.now(timezone.utc)
        db.commit()

        push_notification(
            db=db,
            target_role="ADMIN",
            chapter_name=chapter_name,
            notif_type="submission",
            title=f"Pembaruan Bukti ({standard_id}) - {chapter_name}",
            message=f"Chapter {chapter_name} memperbarui bukti '{title}' untuk ditinjau kembali.",
            link_tab="evaluator"
        )
        return {"message": "Submission berhasil diperbarui! Menunggu verifikasi evaluator."}
    else:
        new_sub = Submission(
            standard_id=standard_id,
            chapter_name=chapter_name,
            title=title,
            description=description,
            url=combined_urls_str,
            file=combined_files_str,
            status=SubmissionStatus.PENDING,
            score_earned=0
        )
        db.add(new_sub)
        db.commit()

        push_notification(
            db=db,
            target_role="ADMIN",
            chapter_name=chapter_name,
            notif_type="submission",
            title=f"Submission Baru ({standard_id}) - {chapter_name}",
            message=f"Chapter {chapter_name} mengunggah bukti '{title}' untuk diaudit.",
            link_tab="evaluator"
        )
        return {"message": "Submission berhasil dibuat!"}