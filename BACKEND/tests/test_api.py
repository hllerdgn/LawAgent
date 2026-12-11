"""
tests/test_api.py — API endpoint entegrasyon testleri
======================================================
Gerçek Groq/Qdrant bağlantısı gerektirmez (mock'lanmış).
"""

import pytest


pytestmark = pytest.mark.asyncio


# ── GET /health ───────────────────────────────────────────────────────────────

async def test_health_returns_200(client):
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "version" in data


# ── POST /ask — Başarılı yanıt ───────────────────────────────────────────────

async def test_ask_success(client):
    response = await client.post("/ask", json={
        "query": "Kira sözleşmesi nasıl feshedilir?",
        "session_id": "test-session",
        "k": 5,
    })
    assert response.status_code == 200
    data = response.json()
    assert "answer" in data
    assert isinstance(data["sources"], list)


# ── POST /ask — Validation hataları ─────────────────────────────────────────

async def test_ask_empty_query_returns_422(client):
    """Boş query Pydantic min_length=2 ile 422 döndürmeli."""
    response = await client.post("/ask", json={"query": ""})
    assert response.status_code == 422


async def test_ask_single_char_query_returns_422(client):
    """1 karakter query 422 döndürmeli."""
    response = await client.post("/ask", json={"query": "a"})
    assert response.status_code == 422


async def test_ask_k_too_large_returns_422(client):
    """k > 20 → 422."""
    response = await client.post("/ask", json={"query": "test sorusu", "k": 100})
    assert response.status_code == 422


async def test_ask_k_zero_returns_422(client):
    """k < 1 → 422."""
    response = await client.post("/ask", json={"query": "test sorusu", "k": 0})
    assert response.status_code == 422


# ── POST /ask — Rate limit 429 ────────────────────────────────────────────────

async def test_ask_rate_limit_returns_429(client, mock_generator):
    """generate() 'rate_limit' hatası döndürünce /ask 429 vermeli."""
    original = mock_generator.generate.return_value
    mock_generator.generate.return_value = {
        "answer": "Kota aşıldı.",
        "sources": [],
        "error": "rate_limit",
    }
    response = await client.post("/ask", json={"query": "test sorusu"})
    assert response.status_code == 429
    # Sonraki testler için reset
    mock_generator.generate.return_value = original


# ── POST /ask — Timeout 408 ──────────────────────────────────────────────────

async def test_ask_timeout_returns_408(client, mock_generator):
    """generate() 'timeout' hatası döndürünce /ask 408 vermeli."""
    original = mock_generator.generate.return_value
    mock_generator.generate.return_value = {
        "answer": "Zaman aşımı.",
        "sources": [],
        "error": "timeout",
    }
    response = await client.post("/ask", json={"query": "test sorusu"})
    assert response.status_code == 408
    mock_generator.generate.return_value = original


# ── Admin endpoint'leri — Session Cookie Doğrulama ───────────────────────────

async def test_admin_documents_without_session_returns_401(client):
    """admin_session cookie olmadan /admin/documents → 401."""
    response = await client.get("/admin/documents")
    assert response.status_code == 401
    assert "Giriş yapılmamış" in response.json()["detail"]


async def test_admin_stats_without_session_returns_401(client):
    """admin_session cookie olmadan /admin/stats → 401."""
    response = await client.get("/admin/stats")
    assert response.status_code == 401


async def test_admin_with_unauthorized_email_returns_401(client, monkeypatch):
    """Yetkisiz e-posta ile oluşturulan token → 401."""
    from src.config import settings as settings_module
    from src.admin.google_auth import create_session_token

    monkeypatch.setattr(settings_module.settings, "ADMIN_EMAIL", "authorized@lawagent.com")
    fake_token = create_session_token("hacker@gmail.com")

    client.cookies.set("admin_session", fake_token)
    response = await client.get("/admin/documents")
    assert response.status_code == 401
    assert "Geçersiz oturum" in response.json()["detail"]


async def test_admin_documents_list_with_valid_session(client, monkeypatch):
    """ADMIN_EMAIL ile eşleşen geçerli session cookie ile /admin/documents → 200."""
    from src.config import settings as settings_module
    from src.admin.google_auth import create_session_token

    admin_email = "superadmin@lawagent.com"
    monkeypatch.setattr(settings_module.settings, "ADMIN_EMAIL", admin_email)
    valid_token = create_session_token(admin_email)

    client.cookies.set("admin_session", valid_token)
    response = await client.get("/admin/documents")
    assert response.status_code == 200
    assert "documents" in response.json()


# ── GET /health ───────────────────────────────────────────────────────────────

async def test_metrics_endpoint(client):
    response = await client.get("/metrics")
    assert response.status_code == 200
    assert "lawagent_sessions_total" in response.text


# ── Secret Separation Test ───────────────────────────────────────────────────

async def test_secrets_are_separated_and_valid():
    """SESSION_SECRET ve JWT_SECRET birbirinden ayrı ve güvenli olmalı."""
    from src.config.settings import settings
    assert settings.JWT_SECRET, "JWT_SECRET boş olamaz"
    assert settings.SESSION_SECRET, "SESSION_SECRET boş olamaz"
    assert settings.JWT_SECRET != settings.SESSION_SECRET, "JWT_SECRET ve SESSION_SECRET aynı olamaz!"
    assert len(settings.JWT_SECRET) >= 32, "JWT_SECRET en az 32 karakter olmalı"
    assert len(settings.SESSION_SECRET) >= 32, "SESSION_SECRET en az 32 karakter olmalı"


# ── POST /admin/auth/logout ───────────────────────────────────────────────────

async def test_rag_config_rejects_out_of_range_and_unknown_model(client, monkeypatch):
    from src.config import settings as settings_module
    from src.admin.google_auth import create_session_token

    admin_email = "superadmin@lawagent.com"
    monkeypatch.setattr(settings_module.settings, "ADMIN_EMAIL", admin_email)
    client.cookies.set("admin_session", create_session_token(admin_email))

    too_big = await client.patch("/admin/rag/config", json={"default_ask_k": 10000})
    assert too_big.status_code == 422

    hot = await client.patch("/admin/rag/config", json={"llm_temperature": 2.5})
    assert hot.status_code == 422

    bad_model = await client.patch("/admin/rag/config", json={"groq_model": "not-a-real-model"})
    assert bad_model.status_code == 422


async def test_contact_submit_is_public_not_under_admin(client):
    response = await client.post("/admin/contact/submit", json={
        "name": "Test",
        "email": "a@b.com",
        "subject": "Konu",
        "message": "Bu mesaj on bes karakterden uzun.",
    })
    assert response.status_code in (404, 401, 405)

    honeypot = await client.post("/contact/submit", json={
        "name": "Test",
        "email": "a@b.com",
        "subject": "Konu",
        "message": "Bu mesaj on bes karakterden uzun.",
        "website": "http://spam.example",
    })
    assert honeypot.status_code == 200
    assert "id" not in honeypot.json()


async def test_admin_logout_clears_cookie(client):
    """Logout isteği admin_session çerezini silmelidir."""
    response = await client.post("/admin/auth/logout")
    assert response.status_code == 200
    assert response.json() == {"ok": True}
    # Set-Cookie başlığında admin_session'ın silindiğini veya max-age=0/boş olduğunu kontrol et
    set_cookie_headers = response.headers.get_list("set-cookie")
    assert any("admin_session" in h for h in set_cookie_headers)

