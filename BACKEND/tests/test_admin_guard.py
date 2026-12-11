"""
tests/test_admin_guard.py — Admin Route Auth Guard Testi
=========================================================
/admin prefix'i altındaki her endpoint'in oturumsuz çağrıda 401 döndüğünü
otomatik doğrular. Yeni eklenen her admin route'u da kapsanır.

Bilinçli olarak herkese açık bırakılan path'ler OPEN_ADMIN_PATHS'te tanımlanır.
Blog listesi ve iletişim formu /admin altında olmamalıdır.
"""

import re
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

_BACKEND = str(Path(__file__).resolve().parent.parent)
_SRC = str(Path(__file__).resolve().parent.parent / "src")
for _p in [_BACKEND, _SRC]:
    if _p not in sys.path:
        sys.path.insert(0, _p)

OPEN_ADMIN_PATHS = {
    "/admin/auth/google/login",
    "/admin/auth/google/callback",
    "/admin/auth/logout",
}

PUBLIC_PATHS = {
    "/contact/submit",
    "/public/blog",
    "/public/blog/{slug}",
    "/public/practice-areas",
}


def _build_app():
    with patch.dict("sys.modules", {
        "sentence_transformers": MagicMock(),
        "torch": MagicMock(),
        "transformers": MagicMock(),
        "qdrant_client": MagicMock(__path__=[]),
        "qdrant_client.http": MagicMock(__path__=[]),
        "qdrant_client.http.models": MagicMock(),
        "groq": MagicMock(),
        "sentry_sdk": MagicMock(),
        "sentry_sdk.integrations": MagicMock(),
        "sentry_sdk.integrations.fastapi": MagicMock(),
    }):
        from api.app import create_application
        return create_application()


_APP = _build_app()


def _admin_routes():
    for r in _APP.routes:
        path = getattr(r, "path", "")
        methods = getattr(r, "methods", set()) or set()
        if not path.startswith("/admin"):
            continue
        if path in OPEN_ADMIN_PATHS:
            continue
        for m in (methods - {"HEAD", "OPTIONS"}):
            yield m, path


_ROUTES = list(_admin_routes())


@pytest.mark.parametrize("method,path", _ROUTES, ids=[f"{m} {p}" for m, p in _ROUTES])
def test_admin_route_requires_session(method, path):
    from starlette.testclient import TestClient
    client = TestClient(_APP, raise_server_exceptions=False)
    test_path = re.sub(r"\{[^}]+\}", "x", path)
    response = client.request(method, test_path)
    assert response.status_code == 401, (
        f"{method} {path} oturumsuz {response.status_code} döndü"
    )


def test_open_admin_paths_exist():
    registered_paths = {getattr(r, "path", "") for r in _APP.routes}
    for p in OPEN_ADMIN_PATHS:
        assert p in registered_paths, (
            f"OPEN_ADMIN_PATHS'te tanımlı '{p}' app route'larında bulunamadı"
        )


def test_public_content_is_not_under_admin():
    registered = {getattr(r, "path", "") for r in _APP.routes}
    for p in PUBLIC_PATHS:
        assert p in registered, f"Public path '{p}' kayıtlı değil — public router bağlanmamış olabilir."
        assert not p.startswith("/admin"), p
    leaked = [
        getattr(r, "path", "")
        for r in _APP.routes
        if getattr(r, "path", "") in {
            "/admin/contact/submit",
            "/admin/public/blog",
            "/admin/public/blog/{slug}",
            "/admin/public/practice-areas",
        }
    ]
    assert not leaked, f"/admin altında herkese açık endpoint kaldı: {leaked}"


def test_admin_route_count_sanity():
    admin_count = sum(
        len(getattr(r, "methods", set()) - {"HEAD", "OPTIONS"})
        for r in _APP.routes
        if getattr(r, "path", "").startswith("/admin")
    )
    assert admin_count >= 25, (
        f"Sadece {admin_count} admin route bulundu — beklenen en az 25. "
        "Router register edilmemiş olabilir."
    )
