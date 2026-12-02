import io
import os
import json
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Any, Dict
from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from fpdf import FPDF
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor

from app.core.database import get_db
from app.models.models import ProjectReportTemplate, ProjectReportSubmission
from app.routers.notifications import push_notification
from app.core.timezone import now_wib_naive

router = APIRouter()
WIB = timezone(timedelta(hours=7))

PROJECT_UPLOAD_DIR = "uploads/project_reports"
os.makedirs(PROJECT_UPLOAD_DIR, exist_ok=True)


def is_deadline_passed(deadline_str: Optional[str]) -> bool:
    if not deadline_str:
        return False
    clean_str = str(deadline_str).strip()
    if not clean_str:
        return False
    try:
        if len(clean_str) == 10:
            dt = datetime.strptime(clean_str, "%Y-%m-%d").replace(hour=23, minute=59, second=59, tzinfo=WIB)
        else:
            dt = datetime.fromisoformat(clean_str.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=WIB)
        return datetime.now(WIB) > dt
    except Exception:
        return False


def _sanitize_latin1(text_val: str) -> str:
    if not text_val:
        return "-"
    replacements = {
        "\u2013": "-", "\u2014": "-", "\u2018": "'", "\u2019": "'",
        "\u201c": '"', "\u201d": '"', "\u2022": "*", "\u2026": "..."
    }
    s = str(text_val)
    for k, v in replacements.items():
        s = s.replace(k, v)
    return s.encode("latin-1", "replace").decode("latin-1")


def _extract_structured_sections(db: Session, report: ProjectReportSubmission):
    answers = report.answers_json or {}
    if isinstance(answers, str):
        answers = json.loads(answers)

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    categories = (tpl.award_categories_json or []) if tpl else []
    target_cat_name = report.award_category or answers.get("_selected_category") or ""

    matched_cat = next(
        (c for c in categories if isinstance(c, dict) and c.get("name") == target_cat_name),
        None
    )

    sections_output = []
    if matched_cat and isinstance(matched_cat.get("sections"), list):
        for sec in matched_cat["sections"]:
            q_items = []
            for q in sec.get("questions", []):
                q_key = q.get("key")
                q_items.append({
                    "question": q.get("question", q_key),
                    "answer": answers.get(q_key, "-")
                })
            sections_output.append({
                "title": sec.get("title", "Section"),
                "weight": sec.get("weight", 0),
                "items": q_items
            })
    else:
        fallback_items = [
            {"question": k.replace("_", " ").title(), "answer": str(v)}
            for k, v in answers.items()
            if not k.startswith("_") and k != "best_photos"
        ]
        if fallback_items:
            sections_output.append({"title": "Project Details", "weight": 100, "items": fallback_items})

    return answers, matched_cat, sections_output


class ProjectSchemaUpdate(BaseModel):
    title: str
    description: Optional[str] = ""
    deadline: Optional[str] = "2026-12-31"
    award_categories: List[Any] = []
    fields: List[Dict[str, Any]] = []


class ProjectReportPayload(BaseModel):
    chapter_name: str
    project_title: str
    answers: Dict[str, Any] = {}
    apply_national_convention: bool = False
    award_category: Optional[str] = None
    award_pitch: Optional[str] = None
    is_admin_override: bool = False


class ApplyAwardPayload(BaseModel):
    apply_national_convention: bool = True
    award_category: Optional[str] = None
    award_pitch: Optional[str] = None
    is_admin_override: bool = False


class ProjectReviewPayload(BaseModel):
    status: str
    evaluator_score: int = 0
    evaluator_notes: Optional[str] = ""


# ==========================================
# 1. FORM TEMPLATE (ASSESSOR BUILDER)
# ==========================================
@router.get("/schema")
def get_project_report_schema(db: Session = Depends(get_db)):
    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    if not tpl:
        return {
            "id": None,
            "title": "Project Report Submission Form",
            "description": "",
            "deadline": "2026-12-31",
            "award_categories": [],
            "fields": [],
            "is_expired": False
        }
    return {
        "id": tpl.id,
        "title": tpl.title,
        "description": tpl.description or "",
        "deadline": tpl.deadline or "2026-12-31",
        "award_categories": tpl.award_categories_json or [],
        "fields": tpl.form_schema_json or [],
        "is_expired": is_deadline_passed(tpl.deadline)
    }


@router.put("/schema")
def save_project_report_schema(payload: ProjectSchemaUpdate, db: Session = Depends(get_db)):
    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    if not tpl:
        tpl = ProjectReportTemplate(
            title=payload.title,
            description=payload.description,
            deadline=payload.deadline,
            award_categories_json=payload.award_categories,
            form_schema_json=payload.fields,
            is_active=True
        )
        db.add(tpl)
    else:
        tpl.title = payload.title
        tpl.description = payload.description
        tpl.deadline = payload.deadline
        tpl.award_categories_json = payload.award_categories
        tpl.form_schema_json = payload.fields
        tpl.updated_at = now_wib_naive()

    db.commit()
    db.refresh(tpl)
    return {"message": "Konfigurasi Form Project Report & Award berhasil disimpan!"}


# ==========================================
# 2. UPLOAD FOTO BUKTI (2-3 FOTO, MAKS 1 MB)
# ==========================================
@router.post("/upload-photos")
async def upload_project_photos(files: List[UploadFile] = File(...)):
    if len(files) > 3:
        raise HTTPException(status_code=400, detail="Maksimal 3 foto yang diperbolehkan.")

    uploaded_urls = []
    ts = int(datetime.now().timestamp())
    for idx, f in enumerate(files):
        if not f.filename:
            continue
        content = await f.read()
        if len(content) > 1 * 1024 * 1024:
            raise HTTPException(
                status_code=400,
                detail=f"Ukuran file '{f.filename}' melebihi batas maksimal 1 MB."
            )
        safe_name = f"{ts}_{idx}_{f.filename.replace(' ', '_')}"
        dest = os.path.join(PROJECT_UPLOAD_DIR, safe_name)
        with open(dest, "wb") as out:
            out.write(content)
        uploaded_urls.append(f"/uploads/project_reports/{safe_name}")

    return {"urls": uploaded_urls}


# ==========================================
# 3. CHAPTER PIC ENDPOINTS (LIST, CREATE, EDIT, PROMOTE AWARD)
# ==========================================
@router.get("/chapter/{chapter_name}")
def get_chapter_project_reports(chapter_name: str, db: Session = Depends(get_db)):
    clean = chapter_name.replace("JCI ", "").strip()
    return db.query(ProjectReportSubmission).filter(
        ProjectReportSubmission.chapter_name.ilike(f"%{clean}%")
    ).order_by(ProjectReportSubmission.updated_at.desc()).all()


@router.post("/submit")
def create_project_report(payload: ProjectReportPayload, db: Session = Depends(get_db)):
    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    if tpl and not payload.is_admin_override and is_deadline_passed(tpl.deadline):
        raise HTTPException(
            status_code=403,
            detail=f"Batas waktu pengumpulan Project Report ({tpl.deadline}) telah berakhir."
        )

    selected_cat = (payload.award_category or payload.answers.get("_selected_category") or "").strip()
    if payload.apply_national_convention and not selected_cat:
        raise HTTPException(
            status_code=400,
            detail="Silakan pilih Kategori Award National Convention."
        )

    new_report = ProjectReportSubmission(
        chapter_name=payload.chapter_name,
        project_title=payload.project_title.strip(),
        answers_json=payload.answers,
        apply_national_convention=payload.apply_national_convention,
        award_category=selected_cat or None,
        award_pitch=payload.award_pitch.strip() if payload.apply_national_convention and payload.award_pitch else None,
        status="Submitted",
        submitted_at=now_wib_naive()
    )
    db.add(new_report)
    db.commit()
    db.refresh(new_report)

    award_tag = f" [Nominasi Award: {selected_cat}]" if payload.apply_national_convention else ""
    push_notification(
        db=db,
        target_role="ADMIN",
        chapter_name=payload.chapter_name,
        notif_type="submission",
        title=f"Project Report Baru - {payload.chapter_name}",
        message=f"'{new_report.project_title}'{award_tag} telah dikirimkan oleh {payload.chapter_name}.",
        link_tab="evaluator"
    )

    return {"message": "Project Report berhasil disimpan!", "data": new_report}


@router.put("/{report_id}")
def update_project_report(report_id: int, payload: ProjectReportPayload, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    if tpl and not payload.is_admin_override and is_deadline_passed(tpl.deadline):
        raise HTTPException(
            status_code=403,
            detail=f"Batas waktu pengumpulan ({tpl.deadline}) telah berakhir. Laporan terkunci."
        )

    selected_cat = (payload.award_category or payload.answers.get("_selected_category") or report.award_category or "").strip()
    if payload.apply_national_convention and not selected_cat:
        raise HTTPException(
            status_code=400,
            detail="Silakan pilih Kategori Award National Convention."
        )

    report.project_title = payload.project_title.strip()
    report.answers_json = payload.answers
    report.apply_national_convention = payload.apply_national_convention
    report.award_category = selected_cat or None
    report.award_pitch = payload.award_pitch.strip() if payload.apply_national_convention and payload.award_pitch else None
    report.status = "Submitted"
    report.updated_at = now_wib_naive()

    db.commit()
    db.refresh(report)

    push_notification(
        db=db,
        target_role="ADMIN",
        chapter_name=report.chapter_name,
        notif_type="submission",
        title=f"Pembaruan Project Report - {report.chapter_name}",
        message=f"Chapter {report.chapter_name} memperbarui laporan '{report.project_title}'.",
        link_tab="evaluator"
    )

    return {"message": "Perubahan Project Report berhasil disimpan!", "data": report}


@router.patch("/{report_id}/apply-award")
def toggle_apply_award(report_id: int, payload: ApplyAwardPayload, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    if tpl and not payload.is_admin_override and is_deadline_passed(tpl.deadline):
        raise HTTPException(
            status_code=403,
            detail=f"Batas waktu pengajuan ({tpl.deadline}) telah berakhir."
        )

    if payload.apply_national_convention:
        target_cat = (payload.award_category or report.award_category or "").strip()
        if not target_cat:
            raise HTTPException(
                status_code=400,
                detail="Kategori Award belum dipilih. Silakan lengkapi kategori terlebih dahulu."
            )
        report.apply_national_convention = True
        report.award_category = target_cat
        if payload.award_pitch is not None:
            report.award_pitch = payload.award_pitch.strip()
        msg = f"Berhasil! '{report.project_title}' resmi diajukan untuk nominasi {target_cat}."

        push_notification(
            db=db,
            target_role="ADMIN",
            chapter_name=report.chapter_name,
            notif_type="submission",
            title=f"Nominasi Award Baru - {report.chapter_name}",
            message=f"'{report.project_title}' diajukan ke kategori {target_cat}.",
            link_tab="evaluator"
        )
    else:
        report.apply_national_convention = False
        msg = f"Pengajuan Award untuk '{report.project_title}' dibatalkan (kembali sebagai Regular Project Report)."

    report.updated_at = now_wib_naive()
    db.commit()
    db.refresh(report)
    return {"message": msg, "data": report}


@router.delete("/{report_id}")
def delete_project_report(report_id: int, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")
    db.delete(report)
    db.commit()
    return {"message": "Project Report berhasil dihapus."}


# ==========================================
# 4. NATIONAL ASSESSOR AUDIT ENDPOINTS
# ==========================================
@router.get("/admin/all")
def get_all_project_reports_admin(only_award: bool = False, db: Session = Depends(get_db)):
    query = db.query(ProjectReportSubmission)
    if only_award:
        query = query.filter(ProjectReportSubmission.apply_national_convention == True)
    return query.order_by(ProjectReportSubmission.updated_at.desc()).all()


@router.put("/admin/review/{report_id}")
def review_project_report(report_id: int, payload: ProjectReviewPayload, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")

    report.status = payload.status
    report.evaluator_score = payload.evaluator_score
    report.evaluator_notes = payload.evaluator_notes
    report.updated_at = now_wib_naive()

    db.commit()
    db.refresh(report)

    status_lower = (report.status or "").lower()
    is_rev = any(k in status_lower for k in ["reject", "revis", "decline"])

    push_notification(
        db=db,
        target_role="CHAPTER",
        chapter_name=report.chapter_name,
        notif_type="revision" if is_rev else "approved",
        title=f"Penilaian Project: {report.status} ({report.evaluator_score} pts)",
        message=report.evaluator_notes or f"Laporan '{report.project_title}' telah dinilai oleh Assessor.",
        link_tab="project-reports"
    )

    return {"message": "Hasil penilaian Project Report tersimpan!", "data": report}


# ==========================================
# 5. EXPORT TO PDF (OFFICIAL DOSSIER)
# ==========================================
@router.get("/{report_id}/export/pdf")
def export_project_report_pdf(report_id: int, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")

    answers, matched_cat, sections = _extract_structured_sections(db, report)

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # Header Banner Navy
    pdf.set_fill_color(10, 37, 64)
    pdf.rect(0, 0, 210, 34, style="F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_xy(14, 9)
    pdf.cell(0, 7, "JCI INDONESIA - PROJECT REPORT & AWARD DOSSIER", ln=True)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_x(14)
    cat_label = report.award_category or "General Project Report"
    pdf.cell(0, 5, _sanitize_latin1(f"Category: {cat_label}"), ln=True)

    pdf.ln(14)
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 13)
    pdf.multi_cell(0, 7, _sanitize_latin1(report.project_title))
    pdf.ln(2)

    # Metadata Box
    pdf.set_fill_color(241, 245, 249)
    meta_rows = [
        ("Local Organization", answers.get("local_organization") or f"JCI {report.chapter_name}"),
        ("Nominator Email", answers.get("nominator_email", "-")),
        ("Period", f"{answers.get('start_date', '-')} s/d {answers.get('end_date', '-')}"),
        ("Award Nomination", "YES - National Convention Award" if report.apply_national_convention else "Regular Project Report"),
        ("Evaluation Status", f"{report.status} ({report.evaluator_score} pts)")
    ]
    for label, val in meta_rows:
        pdf.set_font("Helvetica", "B", 9)
        pdf.cell(48, 6, _sanitize_latin1(f"{label}:"), border=0, fill=True)
        pdf.set_font("Helvetica", "", 9)
        pdf.cell(0, 6, _sanitize_latin1(str(val)), border=0, fill=True, ln=True)

    pdf.ln(3)
    for key_lbl, key_name in [("Purpose", "purpose"), ("Overview", "overview")]:
        if answers.get(key_name):
            pdf.set_font("Helvetica", "B", 9)
            pdf.cell(0, 5, f"{key_lbl}:", ln=True)
            pdf.set_font("Helvetica", "", 9)
            pdf.multi_cell(0, 5, _sanitize_latin1(answers.get(key_name)))
            pdf.ln(2)

    if report.award_pitch:
        pdf.set_fill_color(254, 243, 199)
        pdf.set_font("Helvetica", "B", 9)
        pdf.cell(0, 6, "Award Nomination Highlight:", fill=True, ln=True)
        pdf.set_font("Helvetica", "", 9)
        pdf.multi_cell(0, 5, _sanitize_latin1(report.award_pitch), fill=True)
        pdf.ln(3)

    # Render Best Photos jika ada di server
    photos = answers.get("best_photos") or []
    valid_photos = []
    for p_url in photos[:3]:
        rel_path = str(p_url).lstrip("/")
        if os.path.exists(rel_path):
            valid_photos.append(rel_path)

    if valid_photos:
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(0, 6, "Best Documentation Photos:", ln=True)
        y_img = pdf.get_y()
        x_img = 14
        for img_path in valid_photos:
            try:
                pdf.image(img_path, x=x_img, y=y_img, w=58, h=38)
                x_img += 62
            except Exception:
                pass
        pdf.set_y(y_img + 42)

    # Render Sections & Q&A
    for s_idx, sec in enumerate(sections, start=1):
        pdf.ln(3)
        pdf.set_fill_color(0, 151, 215)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(0, 7, _sanitize_latin1(f"  {s_idx}. {sec['title']} (Weight: {sec['weight']}%)"), fill=True, ln=True)
        pdf.set_text_color(15, 23, 42)
        pdf.ln(2)

        for q_idx, item in enumerate(sec["items"], start=1):
            pdf.set_font("Helvetica", "B", 9)
            pdf.multi_cell(0, 5, _sanitize_latin1(f"{q_idx}) {item['question']}"))
            pdf.set_font("Helvetica", "", 9)
            pdf.set_text_color(51, 65, 85)
            pdf.multi_cell(0, 5, _sanitize_latin1(item["answer"] or "-"))
            pdf.set_text_color(15, 23, 42)
            pdf.ln(2)

    buf = io.BytesIO(pdf.output())
    safe_filename = f"JCI_Report_{report.chapter_name}_{report.id}.pdf".replace(" ", "_")
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'}
    )


# ==========================================
# 6. EXPORT TO POWERPOINT (.PPTX PITCH DECK)
# ==========================================
@router.get("/{report_id}/export/pptx")
def export_project_report_pptx(report_id: int, db: Session = Depends(get_db)):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Project Report tidak ditemukan.")

    answers, matched_cat, sections = _extract_structured_sections(db, report)

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    NAVY = RGBColor(10, 37, 64)
    JCI_BLUE = RGBColor(0, 151, 215)
    GOLD = RGBColor(245, 158, 11)
    WHITE = RGBColor(255, 255, 255)
    SLATE = RGBColor(30, 41, 59)

    # --- SLIDE 1: COVER SLIDE ---
    s1 = prs.slides.add_slide(blank_layout)
    bg = s1.shapes.add_shape(1, Inches(0), Inches(0), Inches(13.333), Inches(7.5))
    bg.fill.solid()
    bg.fill.fore_color.rgb = NAVY
    bg.line.fill.background()

    accent = s1.shapes.add_shape(1, Inches(0.8), Inches(1.2), Inches(1.4), Inches(0.08))
    accent.fill.solid()
    accent.fill.fore_color.rgb = GOLD
    accent.line.fill.background()

    tb = s1.shapes.add_textbox(Inches(0.8), Inches(1.5), Inches(11.5), Inches(4.8))
    tf = tb.text_frame
    tf.word_wrap = True

    p_kicker = tf.paragraphs[0]
    p_kicker.text = "JCI INDONESIA NATIONAL CONVENTION AWARDS" if report.apply_national_convention else "JCI INDONESIA PROJECT REPORT"
    p_kicker.font.size = Pt(14)
    p_kicker.font.bold = True
    p_kicker.font.color.rgb = GOLD

    p_title = tf.add_paragraph()
    p_title.text = report.project_title
    p_title.font.size = Pt(34)
    p_title.font.bold = True
    p_title.font.color.rgb = WHITE
    p_title.space_before = Pt(14)

    p_cat = tf.add_paragraph()
    p_cat.text = report.award_category or "General Project Submission"
    p_cat.font.size = Pt(18)
    p_cat.font.color.rgb = JCI_BLUE
    p_cat.space_before = Pt(16)

    p_org = tf.add_paragraph()
    org_name = answers.get("local_organization") or f"JCI {report.chapter_name}"
    p_org.text = f"{org_name}  |  Period: {answers.get('start_date', '-')} - {answers.get('end_date', '-')}"
    p_org.font.size = Pt(14)
    p_org.font.color.rgb = RGBColor(203, 213, 225)
    p_org.space_before = Pt(24)

    # --- SLIDE 2: EXECUTIVE OVERVIEW & PHOTOS ---
    s2 = prs.slides.add_slide(blank_layout)
    hdr2 = s2.shapes.add_shape(1, Inches(0), Inches(0), Inches(13.333), Inches(1.1))
    hdr2.fill.solid()
    hdr2.fill.fore_color.rgb = NAVY
    hdr2.line.fill.background()

    htb2 = s2.shapes.add_textbox(Inches(0.7), Inches(0.28), Inches(11.8), Inches(0.6))
    hp2 = htb2.text_frame.paragraphs[0]
    hp2.text = "01. Executive Overview & Key Highlights"
    hp2.font.size = Pt(22)
    hp2.font.bold = True
    hp2.font.color.rgb = WHITE

    body2 = s2.shapes.add_textbox(Inches(0.7), Inches(1.4), Inches(7.5), Inches(5.5))
    btf2 = body2.text_frame
    btf2.word_wrap = True

    for heading, txt in [
        ("Purpose", answers.get("purpose", "-")),
        ("Overview", answers.get("overview", "-")),
        ("Award Highlight", report.award_pitch or "-")
    ]:
        p_h = btf2.add_paragraph()
        p_h.text = heading.upper()
        p_h.font.size = Pt(12)
        p_h.font.bold = True
        p_h.font.color.rgb = JCI_BLUE
        p_h.space_before = Pt(10)

        p_b = btf2.add_paragraph()
        p_b.text = str(txt)
        p_b.font.size = Pt(14)
        p_b.font.color.rgb = SLATE
        p_b.space_before = Pt(4)

    photos = answers.get("best_photos") or []
    y_pic = Inches(1.5)
    for p_url in photos[:2]:
        rel_path = str(p_url).lstrip("/")
        if os.path.exists(rel_path):
            try:
                s2.shapes.add_picture(rel_path, Inches(8.6), y_pic, width=Inches(4.0), height=Inches(2.5))
                y_pic += Inches(2.75)
            except Exception:
                pass

    # --- SLIDE 3+: 1 SLIDE PER SEKSI PENILAIAN ---
    for idx, sec in enumerate(sections, start=2):
        slide = prs.slides.add_slide(blank_layout)
        hdr = slide.shapes.add_shape(1, Inches(0), Inches(0), Inches(13.333), Inches(1.1))
        hdr.fill.solid()
        hdr.fill.fore_color.rgb = NAVY
        hdr.line.fill.background()

        htb = slide.shapes.add_textbox(Inches(0.7), Inches(0.28), Inches(11.8), Inches(0.6))
        hp = htb.text_frame.paragraphs[0]
        hp.text = f"0{idx}. {sec['title']} (Weight: {sec['weight']}%)"
        hp.font.size = Pt(20)
        hp.font.bold = True
        hp.font.color.rgb = WHITE

        content_box = slide.shapes.add_textbox(Inches(0.7), Inches(1.35), Inches(11.9), Inches(5.7))
        ctf = content_box.text_frame
        ctf.word_wrap = True

        for q_i, item in enumerate(sec["items"], start=1):
            pq = ctf.add_paragraph()
            pq.text = f"{q_i}. {item['question']}"
            pq.font.size = Pt(12)
            pq.font.bold = True
            pq.font.color.rgb = JCI_BLUE
            pq.space_before = Pt(8)

            pa = ctf.add_paragraph()
            ans_str = str(item["answer"] or "-")
            pa.text = ans_str if len(ans_str) <= 320 else ans_str[:317] + "..."
            pa.font.size = Pt(12)
            pa.font.color.rgb = SLATE
            pa.space_before = Pt(2)

    out_stream = io.BytesIO()
    prs.save(out_stream)
    out_stream.seek(0)

    safe_filename = f"JCI_PitchDeck_{report.chapter_name}_{report.id}.pptx".replace(" ", "_")
    return StreamingResponse(
        out_stream,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'}
    )