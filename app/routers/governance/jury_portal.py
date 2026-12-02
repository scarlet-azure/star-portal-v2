from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import (
    ProjectReportTemplate,
    ProjectReportSubmission,
    AwardJuryScore
)
from . import JuryScorePayload, record_audit_log, validate_jury_token, parse_report_answers
from app.core.timezone import now_wib_naive

router = APIRouter()
templates = Jinja2Templates(directory="app/templates")


@router.get("/jury-portal/{token}", response_class=HTMLResponse)
def render_jury_portal_page(token: str, request: Request, db: Session = Depends(get_db)):
    tok = validate_jury_token(db, token)
    return templates.TemplateResponse(
        request=request,
        name="jury_portal.html",
        context={"jury": tok}
    )


@router.get("/jury-portal/{token}/nominations")
def get_token_jury_nominations(token: str, db: Session = Depends(get_db)):
    tok = validate_jury_token(db, token)

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    categories = (tpl.award_categories_json or []) if tpl else []
    cat_map = {c.get("name"): c.get("sections", []) for c in categories if isinstance(c, dict)}

    query = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.apply_national_convention == True)
    if tok.allowed_category:
        query = query.filter(ProjectReportSubmission.award_category == tok.allowed_category)

    reports = query.order_by(ProjectReportSubmission.award_category.asc(), ProjectReportSubmission.id.asc()).all()
    output = []

    for r in reports:
        my_score = db.query(AwardJuryScore).filter(
            AwardJuryScore.report_id == r.id,
            AwardJuryScore.jury_token_id == tok.id
        ).first()

        answers = parse_report_answers(r.answers_json)
        clean_answers = {k: v for k, v in answers.items() if not k.startswith("_")}

        output.append({
            "report_id": r.id,
            "nominee_code": f"NOM-{r.id:03d}",
            "chapter_name": r.chapter_name,
            "project_title": r.project_title,
            "award_category": r.award_category or "General Award",
            "award_pitch": r.award_pitch or "",
            "sections_rubric": cat_map.get(r.award_category, []),
            "answers": clean_answers,
            "my_score": {
                "section_scores": my_score.section_scores_json if my_score else {},
                "total_score": my_score.total_score if my_score else None,
                "comments": my_score.comments if my_score else ""
            }
        })

    return {
        "judge_name": tok.judge_name,
        "judge_title": tok.judge_title,
        "allowed_category": tok.allowed_category or "Semua Kategori Award",
        "nominations": output
    }


@router.post("/jury-portal/{token}/score/{report_id}")
def submit_token_jury_score(
    token: str,
    report_id: int,
    payload: JuryScorePayload,
    db: Session = Depends(get_db)
):
    tok = validate_jury_token(db, token)
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Nominasi tidak ditemukan.")

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    categories = (tpl.award_categories_json or []) if tpl else []
    matched_cat = next((c for c in categories if isinstance(c, dict) and c.get("name") == report.award_category), None)

    weighted_total = 0.0
    if matched_cat and matched_cat.get("sections"):
        for sec in matched_cat["sections"]:
            s_title = sec.get("title", "")
            weight = float(sec.get("weight", 0))
            raw_val = float(payload.section_scores.get(s_title, 0))
            weighted_total += (raw_val * weight) / 100.0
    else:
        vals = [float(v) for v in payload.section_scores.values()]
        weighted_total = (sum(vals) / len(vals)) if vals else 0.0

    weighted_total = round(weighted_total, 2)

    existing = db.query(AwardJuryScore).filter(
        AwardJuryScore.report_id == report_id,
        AwardJuryScore.jury_token_id == tok.id
    ).first()

    if existing:
        existing.section_scores_json = payload.section_scores
        existing.total_score = weighted_total
        existing.comments = (payload.comments or "").strip()
        existing.scored_at = now_wib_naive()
    else:
        db.add(AwardJuryScore(
            report_id=report_id,
            jury_token_id=tok.id,
            judge_name=f"{tok.judge_name} ({tok.judge_title})",
            section_scores_json=payload.section_scores,
            total_score=weighted_total,
            comments=(payload.comments or "").strip()
        ))

    db.commit()

    all_scores = [j.total_score for j in db.query(AwardJuryScore).filter(AwardJuryScore.report_id == report_id).all()]
    report.evaluator_score = round(sum(all_scores) / len(all_scores)) if all_scores else 0
    report.status = "Award Evaluated"
    db.commit()

    record_audit_log(
        db=db,
        action_type="JURY_SCORE",
        target_entity=f"Nominasi #{report.id} ({report.award_category})",
        details=f"Juri Token '{tok.judge_name}' memberi skor {weighted_total} pts (Panel Avg: {report.evaluator_score} pts)."
    )

    return {"message": f"Terima kasih {tok.judge_name}! Skor {weighted_total} pts berhasil disimpan."}