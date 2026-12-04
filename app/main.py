import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
from app.core.security import hash_password
from app.core.security_middleware import SecurityProtectionMiddleware
from app.models.models import User, UserRole
from app.routers import auth, chapters, standards, submissions, admin, public, leaderboard, kpi, project_reports, tickets, notifications, governance, deadlines_reminder

# ---------------------------------------------------------
# PATH & STATIC / TEMPLATES SETUP
# ---------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

print("DEBUG BASE_DIR (app folder):", BASE_DIR)
print("DEBUG ROOT_DIR (project root):", ROOT_DIR)

# Auto-create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="JCI Indonesia Star Excellence API")

# Middleware CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(
    SecurityProtectionMiddleware,
    max_requests_per_minute=100
)

# Folder uploads berada di root project (luar folder app)
UPLOADS_DIR = ROOT_DIR / "uploads"
if not os.path.exists(UPLOADS_DIR):
    os.makedirs(UPLOADS_DIR)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Folder static berada di dalam folder app (app/static)
STATIC_DIR = BASE_DIR / "static"
print("DEBUG STATIC_DIR path:", STATIC_DIR, "Exists:", os.path.exists(STATIC_DIR))

# Mount langsung menggunakan str(STATIC_DIR) tanpa pengecekan os.path.exists yang berisiko
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Startup Hook: Root Admin Initializer
@app.on_event("startup")
def init_root_admin():
    db = SessionLocal()
    try:
        admin_email = "danielsetiawan22@gmail.com"
        root = db.query(User).filter(User.email == admin_email).first()
        if not root:
            admin_user = User(
                full_name="Daniel Setiawan (National Root Evaluator)",
                email=admin_email,
                username=admin_email,
                hashed_password=hash_password("admin123"),
                role=UserRole.ADMIN,
                chapter_name="National Board",
                is_approved=True
            )
            db.add(admin_user)
            db.commit()
            print(f"Root Admin initialized: {admin_email}")
    except Exception as e:
        print("Error initializing root admin:", e)
    finally:
        db.close()

# Include Modular Routers
app.include_router(public.router)
app.include_router(auth.router, prefix="/auth", tags=["Auth"])
app.include_router(chapters.router, prefix="/chapters", tags=["Chapters"])
app.include_router(standards.router, tags=["Standards"])
app.include_router(submissions.router, prefix="/submissions", tags=["Submissions"])
app.include_router(leaderboard.router, tags=["Leaderboard"])
app.include_router(admin.router, prefix="/admin", tags=["Admin"])
app.include_router(kpi.router)
app.include_router(project_reports.router, prefix="/project-reports", tags=["Project Reports"])
app.include_router(tickets.router, prefix="/tickets", tags=["Support Tickets"])
app.include_router(notifications.router, prefix="/notifications", tags=["Notifications"])
app.include_router(governance.router, prefix="/governance", tags=["Governance & Jury"])
app.include_router(deadlines_reminder.router)