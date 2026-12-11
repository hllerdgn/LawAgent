"""
src/admin/google_auth.py — Google OAuth ve JWT Session Token Yönetimi
====================================================================
Tek admin kısıtı: Sadece settings.ADMIN_EMAIL whitelist e-postası erişebilir.
Session bilgisi httpOnly cookie içinde JWT olarak saklanır.
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from authlib.integrations.starlette_client import OAuth
from jose import jwt

from src.config.settings import settings

oauth = OAuth()

# Google OAuth Provider kaydı (yalnızca .env / os.getenv üzerinden okunur)
oauth.register(
    name="google",
    client_id=os.getenv("GOOGLE_CLIENT_ID", ""),
    client_secret=os.getenv("GOOGLE_CLIENT_SECRET", ""),
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"},
)


def create_session_token(email: str) -> str:
    """Admin e-postası için 12 saat geçerli JWT session token üretir."""
    payload = {
        "sub": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def verify_session_token(token: str) -> Optional[str]:
    """JWT session token'ı doğrular ve sub (email) döndürür. Hata durumunda None döner."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
        return payload.get("sub")
    except Exception:
        return None
