import os
import json
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, Form, File, UploadFile, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import Submission, SubmissionStatus

router = APIRouter()
UPLOAD_DIR = "uploads/submissions"
os.makedirs(UPLOAD_DIR, exist_ok=True)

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
    files: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db)
):
    existing = db.query(Submission).filter(
        Submission.standard_id == standard_id,
        Submission.chapter_name.ilike(chapter_name)
    ).first()

    # Normalisasi & pembersihan URL agar link teks bebas tanpa http:// tetap valid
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
            except:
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
    if existing and existing.file:
        if existing.file.startswith("["):
            try:
                saved_paths = json.loads(existing.file)
            except:
                saved_paths = [existing.file]
        else:
            saved_paths = [existing.file]

    for file in files:
        if file and file.filename:
            safe_name = f"{int(datetime.now().timestamp())}_{file.filename.replace(' ', '_')}"
            # Diperbaiki agar sesuai dengan UPLOAD_DIR ("uploads/submissions")
            file_path = os.path.join(UPLOAD_DIR, safe_name)
            with open(file_path, "wb") as f:
                f.write(await file.read())
            saved_paths.append(file_path)

    combined_files_str = json.dumps(saved_paths) if saved_paths else None

    if existing:
        existing.title = title
        existing.description = description
        if combined_urls_str is not None: 
            existing.url = combined_urls_str
        if combined_files_str: 
            existing.file = combined_files_str
        existing.status = SubmissionStatus.PENDING
        existing.submitted_at = datetime.now(timezone.utc)
        db.commit()
        return {"message": "Submission berhasil diperbarui!"}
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
        return {"message": "Submission berhasil dibuat!"}