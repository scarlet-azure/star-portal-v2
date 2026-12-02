import smtplib
from sqlalchemy.orm import Session
from app.models.models import Submission, Standard, SubmissionStatus
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

def send_reset_email(to_email: str, code: str):
    print(f"[EMAIL MOCK] Verification OTP Code for {to_email}: {code}")

def calculate_chapter_scores(db: Session, chapter_name: str):
    # Standarisasi nama chapter
    clean_chap = chapter_name.replace("JCI ", "").strip()

    # Query submission yang sudah disetujui (APPROVED)
    submissions = db.query(Submission).filter(
        Submission.chapter_name.ilike(f"%{clean_chap}%"),
        Submission.status == SubmissionStatus.APPROVED.value
    ).all()

    breakdown = {
        "Efficiency": 0,
        "Network": 0,
        "Experience": 0,
        "Outreach": 0,
        "Impact": 0
    }

    # Akumulasi poin per kategori bintang
    for sub in submissions:
        std = db.query(Standard).filter(Standard.id == sub.standard_id).first()
        if std:
            raw_star = std.star.value if hasattr(std.star, 'value') else str(std.star)
            raw_star = raw_star.split('.')[-1].upper()

            star_map = {
                "EFFICIENCY": "Efficiency",
                "NETWORK": "Network",
                "EXPERIENCE": "Experience",
                "OUTREACH": "Outreach",
                "IMPACT": "Impact"
            }
            
            target_key = star_map.get(raw_star)
            if target_key:
                breakdown[target_key] += (sub.score_earned or 0)

    total_score = sum(breakdown.values())
    eff_score = breakdown["Efficiency"]

    # 1. Penentuan Efficiency Band berdasarkan poin Efficiency
    if eff_score >= 135:
        band = "Ultra Efficient Local Organization Management"
    elif eff_score >= 120:
        band = "Super Efficient Local Organization Management"
    elif eff_score >= 100:
        band = "Efficient Local Organization Management"
    elif eff_score >= 90:
        band = "Good Local Organization Management"
    else:
        band = "Under Minimum Standard (<90 pts)"

    # 2. Perhitungan Jumlah Qualified Stars
    qualified_stars = 0
    if eff_score >= 100:
        qualified_stars += 1
        
    eff_passed = eff_score >= 90
    if eff_passed and breakdown["Network"] >= 250:
        qualified_stars += 1
    if eff_passed and breakdown["Experience"] >= 250:
        qualified_stars += 1
    if eff_passed and breakdown["Outreach"] >= 250:
        qualified_stars += 1
    if eff_passed and breakdown["Impact"] >= 250:
        qualified_stars += 1

    return {
        "chapter_name": chapter_name,
        "total_score": total_score,
        "efficiency_band": band,
        "qualified_stars": qualified_stars,
        "breakdown": breakdown
    }
    
def send_ticket_notification_email(
    to_emails: list[str],
    ticket_code: str,
    chapter_name: str,
    sender_name: str,
    category: str,
    subject: str,
    message_text: str,
    is_reply: bool = False
):
    """Mengirim email notifikasi ke seluruh National Admin saat ada tiket komplain/resolusi baru atau balasan."""
    recipients = [e.strip() for e in to_emails if e and "@" in e]
    if not recipients:
        return

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASSWORD", "")
    sender_from = os.getenv("SMTP_FROM", smtp_user)

    if not smtp_user or not smtp_pass:
        print(f"[Ticket Email Skipped - SMTP belum diset] {ticket_code} -> {recipients}")
        return

    action_label = "Balasan Tiket Baru" if is_reply else "Tiket Komplain / Resolusi Baru"
    email_subject = f"[JCI Indonesia KPI] {action_label} ({ticket_code}) - {chapter_name}"

    html_body = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #003A70; color: #ffffff; padding: 16px 24px;">
            <h3 style="margin: 0; font-size: 16px;">JCI Indonesia — Resolution & Support Desk</h3>
            <p style="margin: 4px 0 0; font-size: 12px; color: #bfdbfe;">{action_label}: <strong>{ticket_code}</strong></p>
        </div>
        <div style="padding: 20px 24px; color: #1e293b; font-size: 13px; line-height: 1.6;">
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px;">
                <tr><td style="padding: 4px 0; color: #64748b; width: 130px;">Ticket ID</td><td><strong>{ticket_code}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;">Chapter</td><td><strong>{chapter_name}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;">Kategori</td><td>{category}</td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;">Pengirim</td><td>{sender_name}</td></tr>
                <tr><td style="padding: 4px 0; color: #64748b;">Subjek</td><td><strong>{subject}</strong></td></tr>
            </table>
            <div style="background-color: #f8fafc; border-left: 4px solid #0097D7; padding: 12px 16px; border-radius: 6px; white-space: pre-wrap;">{message_text}</div>
            <p style="margin-top: 18px; font-size: 12px; color: #64748b;">
                Silakan masuk ke <strong>Evaluator Desk → Resolution Tickets</strong> di <a href="https://kpis.jciindonesia.com" style="color: #0097D7;">kpis.jciindonesia.com</a> untuk menanggapi tiket ini.
            </p>
        </div>
    </div>
    """

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = email_subject
        msg["From"] = sender_from
        msg["To"] = ", ".join(recipients)
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(sender_from, recipients, msg.as_string())
    except Exception as e:
        print(f"Warning: Gagal mengirim email notifikasi tiket {ticket_code}: {e}")