from datetime import datetime
from typing import Optional, Dict
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user_optional
from app.models.models import (
    User,
    UserRole,
    ProjectReportTemplate,
    ProjectReportSubmission,
    AwardJuryScore
)
from . import JuryScorePayload, record_audit_log, parse_report_answers
from app.core.timezone import now_wib_naive

router = APIRouter()


@router.get("/awards/jury-pool")
def get_award_jury_pool(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Daftar nominasi Award beserta rincian skor panel juri."""
    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    categories = (tpl.award_categories_json or []) if tpl else []
    cat_map = {c.get("name"): c.get("sections", []) for c in categories if isinstance(c, dict)}

    reports = db.query(ProjectReportSubmission).filter(
        ProjectReportSubmission.apply_national_convention == True
    ).order_by(ProjectReportSubmission.award_category.asc(), ProjectReportSubmission.id.asc()).all()

    results = []
    for r in reports:
        jury_rows = db.query(AwardJuryScore).filter(AwardJuryScore.report_id == r.id).all()
        my_score = next((j for j in jury_rows if current_user and j.judge_id == current_user.id), None)

        scores_list = [j.total_score for j in jury_rows]
        avg_score = round(sum(scores_list) / len(scores_list), 2) if scores_list else 0.0
        spread = round(max(scores_list) - min(scores_list), 2) if len(scores_list) >= 2 else 0.0

        answers = parse_report_answers(r.answers_json)

        results.append({
            "report_id": r.id,
            "nominee_code": f"NOM-{r.id:03d}",
            "chapter_name": r.chapter_name,
            "project_title": r.project_title,
            "award_category": r.award_category or "Uncategorized",
            "award_pitch": r.award_pitch or "",
            "sections_rubric": cat_map.get(r.award_category, []),
            "answers": answers,
            "judge_count": len(jury_rows),
            "avg_score": avg_score,
            "score_spread": spread,
            "needs_calibration": spread > 15.0,
            "my_score": {
                "section_scores": my_score.section_scores_json if my_score else {},
                "total_score": my_score.total_score if my_score else None,
                "comments": my_score.comments if my_score else ""
            },
            "judges_breakdown": [
                {
                    "judge_name": j.judge_name,
                    "section_scores": j.section_scores_json or {},
                    "total_score": j.total_score,
                    "comments": j.comments or "-",
                    "scored_at": j.scored_at.isoformat() if j.scored_at else None
                }
                for j in jury_rows
            ]
        })

    return results


@router.post("/awards/{report_id}/jury-score")
def submit_award_jury_score(
    report_id: int,
    payload: JuryScorePayload,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    report = db.query(ProjectReportSubmission).filter(ProjectReportSubmission.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Nominasi Award tidak ditemukan.")

    judge = current_user or db.query(User).filter(User.role == UserRole.ADMIN).first()
    if not judge:
        raise HTTPException(status_code=401, detail="Akun juri tidak valid.")

    tpl = db.query(ProjectReportTemplate).filter(ProjectReportTemplate.is_active == True).first()
    categories = (tpl.award_categories_json or []) if tpl else []
    matched_cat = next(
        (c for c in categories if isinstance(c, dict) and c.get("name") == report.award_category),
        None
    )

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
        AwardJuryScore.judge_id == judge.id
    ).first()

    if existing:
        existing.section_scores_json = payload.section_scores
        existing.total_score = weighted_total
        existing.comments = (payload.comments or "").strip()
        existing.scored_at = now_wib_naive()
    else:
        db.add(AwardJuryScore(
            report_id=report_id,
            judge_id=judge.id,
            judge_name=judge.full_name or judge.email,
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
        details=f"Juri {judge.full_name} memberikan skor tertimbang {weighted_total} pts (Rata-rata panel: {report.evaluator_score} pts).",
        user=judge
    )

    return {
        "message": f"Skor juri ({weighted_total} pts) berhasil disimpan!",
        "weighted_score": weighted_total,
        "panel_avg": report.evaluator_score
    }


@router.get("/awards/winners-recap")
def get_award_winners_recap(db: Session = Depends(get_db)):
    """Rekapitulasi Pemenang & Top 3 Finalis per Kategori National Convention Awards."""
    reports = db.query(ProjectReportSubmission).filter(
        ProjectReportSubmission.apply_national_convention == True
    ).all()

    grouped: Dict[str, list] = {}
    for r in reports:
        cat = r.award_category or "General Award"
        jury_rows = db.query(AwardJuryScore).filter(AwardJuryScore.report_id == r.id).all()
        scores = [j.total_score for j in jury_rows]
        avg_val = round(sum(scores) / len(scores), 2) if scores else float(r.evaluator_score or 0)

        grouped.setdefault(cat, []).append({
            "report_id": r.id,
            "chapter_name": r.chapter_name,
            "project_title": r.project_title,
            "judge_count": len(jury_rows),
            "final_score": avg_val
        })

    recap = []
    for cat_name, items in grouped.items():
        ranked = sorted(items, key=lambda x: x["final_score"], reverse=True)
        for idx, item in enumerate(ranked, start=1):
            item["rank"] = idx
            item["predicate"] = "WINNER" if idx == 1 and item["final_score"] > 0 else ("FINALIST" if idx <= 3 and item["final_score"] > 0 else "NOMINEE")
        recap.append({
            "category": cat_name,
            "total_nominees": len(ranked),
            "rankings": ranked
        })

    return recap