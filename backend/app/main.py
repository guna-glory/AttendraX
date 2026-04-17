from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.exception_handlers import register_exception_handlers
from .routes.auth import router as auth_router
from .routes.settings import router as settings_router
from .routes.admin import router as admin_router
from .routes.faculty import router as faculty_router
from .routes.students import router as students_router
from .routes.imports import router as imports_router
from .migrations import apply_integrity_migrations, ensure_default_admin
from .database import engine


app = FastAPI(title="Smart Attendance API")

# Enable CORS for frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://[::1]:5173",
        "http://[::1]:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(auth_router, prefix="/api")
app.include_router(settings_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(faculty_router, prefix="/api")
app.include_router(students_router, prefix="/api")
app.include_router(imports_router, prefix="/api")


@app.on_event("startup")
def _startup_migrations() -> None:
    # Idempotent DB integrity upgrades (no API contract changes).
    apply_integrity_migrations(engine)
    # Ensure default admin user exists
    ensure_default_admin(engine)


@app.get("/health")
def health():
    return {"ok": True}
