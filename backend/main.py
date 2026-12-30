from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.session import check_db_connection
from app.routers.auth import router as auth_router
from app.routers.members import router as members_router
from app.routers.loans import router as loans_router
from app.routers.member_support import router as member_support_router
from app.routers.loan_documents import router as loan_documents_router
from app.routers.officer import router as officer_router
from app.routers.officer_risk import router as officer_risk_router
from app.routers.committee import router as committee_router
from app.routers import finance
from app.routers import admin
from app.routers import ml_monitoring

app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(members_router)
app.include_router(loans_router)
app.include_router(member_support_router)
app.include_router(loan_documents_router)
app.include_router(officer_router)
app.include_router(officer_risk_router)
app.include_router(committee_router)
app.include_router(finance.router)
app.include_router(admin.router)
app.include_router(ml_monitoring.router)


@app.get("/")
def root():
    return {
        "service": settings.APP_NAME,
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health")
def health_check():
    return {"status": "ok", "environment": settings.ENVIRONMENT}


@app.get("/api/health/db")
def db_health_check():
    ok, message = check_db_connection()
    return {
        "status": "ok" if ok else "error",
        "database": settings.DB_NAME,
        "message": message,
    }
