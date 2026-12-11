"""
src/admin/auth.py — Admin Kimlik Doğrulama (Google OAuth Session)
================================================================
httpOnly admin_session cookie içindeki JWT token'ı doğrular.
Email, settings.ADMIN_EMAIL whitelist ile eşleşmek zorundadır.
"""

import os
from typing import Optional
from fastapi import Request, HTTPException

from src.config.settings import settings
from core.logging import log
from src.admin.google_auth import verify_session_token


def check_admin_auth_at_startup() -> None:
    """
    Uygulama lifespan başlangıcında çağrılır.
    ENV=production iken OAuth ve Admin ayarları eksikse uygulamayı başlatmaz.
    """
    if settings.ENV == "production":
        missing = []
        if not os.getenv("GOOGLE_CLIENT_ID"):
            missing.append("GOOGLE_CLIENT_ID")
        if not os.getenv("GOOGLE_CLIENT_SECRET"):
            missing.append("GOOGLE_CLIENT_SECRET")
        if not settings.ADMIN_EMAIL:
            missing.append("ADMIN_EMAIL")
        if not settings.JWT_SECRET:
            missing.append("JWT_SECRET")
        if not settings.SESSION_SECRET:
            missing.append("SESSION_SECRET")
        if missing:
            raise RuntimeError(
                f"[Auth] Production ortamında zorunlu OAuth değişkenleri eksik: {', '.join(missing)}"
            )
    else:
        if not settings.ADMIN_EMAIL:
            log.warning("[Auth] ADMIN_EMAIL ayarlanmamış — Google OAuth login çalışmayacaktır.")


def verify_admin_session(request: Request) -> str:
    """
    Admin endpoint'leri için FastAPI Depends() dependency'si.
    admin_session cookie'sinden JWT okur ve ADMIN_EMAIL ile doğrular.
    Başarılı ise doğrulanmış admin e-postasını döndürür.
    """
    token = request.cookies.get("admin_session")
    if not token:
        raise HTTPException(status_code=401, detail="Giriş yapılmamış")

    email = verify_session_token(token)
    if not email or not settings.ADMIN_EMAIL or email.lower() != settings.ADMIN_EMAIL.lower():
        raise HTTPException(status_code=401, detail="Geçersiz oturum")

    return email


# Geriye dönük uyumluluk için alias
verify_admin_key = verify_admin_session
check_admin_key_at_startup = check_admin_auth_at_startup
