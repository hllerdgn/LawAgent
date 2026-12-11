"""
src/admin — SADECE HTTP Katmanı (Route, Auth, Şema, Scraping Job Store)
======================================================================
Bu modül iş mantığı (parsing, chunking, embedding, vb.) barındırmaz.
Tüm iş mantığı src.pipeline altındaki modüllere aittir.
"""

from src.admin.auth import (
    verify_admin_session,
    check_admin_auth_at_startup,
    verify_admin_key,
    check_admin_key_at_startup,
)
from src.admin.routes import router as scrape_router
from src.admin.document_routes import router as document_router
from src.admin import job_store

__all__ = [
    "verify_admin_session",
    "check_admin_auth_at_startup",
    "verify_admin_key",
    "check_admin_key_at_startup",
    "scrape_router",
    "document_router",
    "job_store",
]
