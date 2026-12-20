"""
api/app.py — LawAgent AI FastAPI Uygulaması
============================================
"""

from datetime import datetime
from functools import lru_cache
from typing import Optional
from contextlib import asynccontextmanager

import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration

from fastapi import FastAPI, Request, UploadFile, File, Depends, HTTPException, Security
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

from fastapi.security import APIKeyHeader

from src.config.settings import settings
from core.logging import log
from api.schemas import AskRequest, AskResponse
from src.generator import LegalGenerator, get_retriever, get_generator
from src.admin.auth import verify_admin_session, check_admin_auth_at_startup
from src.admin.routes import router as admin_router
from src.admin.document_routes import router as document_router
from src.admin.content_routes import router as content_router, public_router as content_public_router
from src.admin.rag_routes import router as rag_router
from starlette.middleware.sessions import SessionMiddleware


# ── Sentry Monitoring ─────────────────────────────────────────────────────────
if settings.SENTRY_DSN:
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        integrations=[FastApiIntegration()],
        traces_sample_rate=0.2,
        environment=settings.ENV,
    )
    log.info("[Sentry] Error tracking aktif.")


# ── Dependency Injection ──────────────────────────────────────────────────────
# get_generator is imported from src.generator as singleton (overridable in tests)


# ── Lifecycle & Warmup State ──────────────────────────────────────────────────

import asyncio
import time as _time

_STARTUP_T0 = _time.monotonic()
_startup_state = {
    "ready": False,
    "stage": "initializing",
    "stage_label": "LawAgent AI sunucusu başlatılıyor...",
    "progress": 10,
    "estimated_remaining_sec": 35,
    "error": None,
}


def _run_warmup_sync() -> None:
    try:
        _startup_state.update({
            "stage": "loading_retriever",
            "stage_label": "Mürşit-TR yapay zekâ modeli ve Qdrant veritabanı yükleniyor...",
            "progress": 35,
            "estimated_remaining_sec": 25,
        })
        get_retriever()

        _startup_state.update({
            "stage": "loading_generator",
            "stage_label": "LLM yanıt ve atıf doğrulama motoru hazırlanıyor...",
            "progress": 80,
            "estimated_remaining_sec": 6,
        })
        get_generator()

        _startup_state.update({
            "ready": True,
            "stage": "ready",
            "stage_label": "LawAgent AI hazır",
            "progress": 100,
            "estimated_remaining_sec": 0,
            "error": None,
        })
        log.info("[Startup] LawAgent AI modelleri ve RAG motoru hazır (v6.0).")
    except Exception as exc:
        _startup_state.update({
            "ready": False,
            "stage": "error",
            "stage_label": f"Başlatma hatası: {exc}",
            "estimated_remaining_sec": 0,
            "error": str(exc),
        })
        log.exception(f"[Startup] Arka plan warmup hatası: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    check_admin_auth_at_startup()   # Production'da OAuth/Admin eksikse fail-fast
    # Çalışma alanları ilk çalıştırmada varsayılan değerlerle doldur
    from src.admin.content_store import seed_default_practice_areas
    seed_default_practice_areas()
    # Ağır model ve Qdrant yüklemesini arka planda başlat (port hemen açılsın, /health yanıt versin)
    warmup_task = asyncio.create_task(asyncio.to_thread(_run_warmup_sync))
    log.info("[Startup] LawAgent AI API başlatıldı (v6.0) — modeller arka planda yükleniyor.")
    yield
    if not warmup_task.done():
        warmup_task.cancel()
    from src.generator import _retriever_instance
    if _retriever_instance and hasattr(_retriever_instance, "qdrant"):
        _retriever_instance.qdrant.close()
    log.info("[Shutdown] LawAgent AI API kapatıldı.")



# ── Application Factory ───────────────────────────────────────────────────────

def create_application() -> FastAPI:
    """FastAPI uygulamasını oluşturur ve tüm middleware/route'ları bağlar."""
    app = FastAPI(
        title="LawAgent AI API",
        version="6.0",
        description="Türk Borçlar, Ticaret ve Tüketici Hukuku Asistanı API",
        lifespan=lifespan,
    )

    # ── Session Middleware (OAuth akışı state/nonce için) ─────────────────────
    cookie_secure = settings.COOKIE_SECURE if settings.COOKIE_SECURE is not None else (settings.ENV == "production")
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.SESSION_SECRET or "lawagent-dev-secret-session-key-32chars",
        same_site="lax",
        https_only=cookie_secure,
    )

    # ── CORS (Cookie / Credentials ile uyumlu) ───────────────────────────────
    cors_origins = [o for o in settings.ALLOWED_ORIGINS if o != "*"]
    default_dev_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:7860",
        "http://127.0.0.1:7860",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    for d in default_dev_origins:
        if d not in cors_origins:
            cors_origins.append(d)
    if settings.FRONTEND_URL and settings.FRONTEND_URL not in cors_origins:
        cors_origins.append(settings.FRONTEND_URL)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Admin Router ─────────────────────────────────────────────────────────
    app.include_router(admin_router, prefix="/admin", tags=["Admin"])
    app.include_router(document_router, prefix="/admin", tags=["Documents"])
    app.include_router(content_router, prefix="/admin", tags=["Content"])
    app.include_router(rag_router, prefix="/admin", tags=["RAG Config"])
    app.include_router(content_public_router, tags=["Public"])
    # ── Global Exception Handler ──────────────────────────────────────────────
    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        log.exception(f"[GlobalHandler] Beklenmeyen hata: {exc}")
        headers = {}
        origin = request.headers.get("origin")
        if origin:
            headers["Access-Control-Allow-Origin"] = origin
            headers["Access-Control-Allow-Credentials"] = "true"
        return JSONResponse(
            status_code=500,
            content={"detail": f"Sunucu hatası: {exc}" if settings.ENV != "production" else "Sunucu hatası. Lütfen tekrar deneyin."},
            headers=headers,
        )

    # ── RAG / Soru-Cevap ──────────────────────────────────────────────────────
    @app.post("/ask", response_model=AskResponse, tags=["RAG"])
    async def ask(req: AskRequest, gen: LegalGenerator = Depends(get_generator)):
        """Kullanıcının hukuki sorusunu yanıtlar."""
        result = await run_in_threadpool(
            gen.generate, req.query, req.session_id, req.k, req.client_id or "lawagent-demo"
        )

        error = result.get("error")
        if error == "rate_limit":
            raise HTTPException(status_code=429, detail=result.get("answer", "Kota aşıldı, lütfen bekleyin."))
        if error == "timeout":
            raise HTTPException(status_code=408, detail=result.get("answer", "Sunucu yanıt vermedi."))
        if error and error not in ("", None):
            raise HTTPException(status_code=500, detail=result.get("answer", "Teknik hata."))

        return result

    # ── RAG / Streaming Soru-Cevap (SSE) ────────────────────────────────────────────
    @app.post("/ask/stream", tags=["RAG"])
    async def ask_stream(req: AskRequest, gen: LegalGenerator = Depends(get_generator)):
        """Token token SSE akışı.
        Her token: 'data: <token>\n\n'
        Bitiş:      'data: [DONE]:<json>\n\n'  (sources + intent + meta)
        Hata:       'data: [ERROR]:<mesaj>\n\n'
        """
        import asyncio

        async def event_generator():
            loop = asyncio.get_event_loop()
            sync_gen = gen.generate_stream(
                req.query, req.session_id, req.k, req.client_id or "lawagent-demo"
            )
            sentinel = object()
            while True:
                chunk = await loop.run_in_executor(None, next, sync_gen, sentinel)
                if chunk is sentinel:
                    break
                yield chunk

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    # ── Admin İstatistikleri ──────────────────────────────────────────────────
    @app.get("/admin/stats", tags=["Admin"])
    async def get_admin_stats(
        _: str = Depends(verify_admin_session),
        gen: LegalGenerator = Depends(get_generator),
    ):
        """Sistem kullanım istatistiklerini döndürür. [Admin]"""
        retriever = get_retriever()

        company_docs_count = 0
        try:
            company_docs_count = retriever.qdrant.count(settings.COMPANY_COLLECTION_NAME).count
        except Exception:
            pass

        law_docs_count = 0
        try:
            law_docs_count = retriever.qdrant.count(settings.COLLECTION_NAME).count
        except Exception:
            pass

        total_questions = 0
        recent_queries = []
        for session_id, messages in gen.memory.memory.items():
            for i, msg in enumerate(messages):
                if msg["role"] == "user":
                    total_questions += 1
                    ans = "Cevaplanmadı."
                    if i + 1 < len(messages) and messages[i + 1]["role"] == "assistant":
                        ans_text = messages[i + 1]["content"]
                        ans = ans_text[:220] + "..." if len(ans_text) > 220 else ans_text

                    raw_ts = msg["timestamp"]
                    formatted_date = raw_ts
                    try:
                        formatted_date = datetime.fromisoformat(raw_ts).strftime("%d-%m-%Y %H:%M")
                    except Exception:
                        pass

                    recent_queries.append({
                        "name": f"Oturum #{session_id[:6]}",
                        "subject": msg["content"],
                        "answer": ans,
                        "date": formatted_date,
                        "raw_date": raw_ts,
                    })

        recent_queries.sort(key=lambda x: x["raw_date"], reverse=True)

        return {
            "company_docs": company_docs_count,
            "law_docs": law_docs_count,
            "total_questions": total_questions,
            "recent_queries": recent_queries[:10],
        }

    # ── Embedding / Qdrant Koleksiyon İstatistikleri ──────────────────────────
    @app.get("/admin/embedding/status", tags=["Admin"])
    async def get_embedding_status(_: str = Depends(verify_admin_session)):
        """
        Qdrant koleksiyonlarının vektör sayısı ve model bilgisini döndürür.
        Admin panelindeki Embedding Yönetimi sayfası bu endpoint'i kullanır.
        """
        retriever = get_retriever()
        result = {
            "model_name": "newmindai/Mursit-Base-TR-Retrieval",
            "model_type": "ModernBERT-base",
            "vector_dimension": 768,
            "distance_metric": "cosine",
            "max_sequence_length": 1024,
            "collections": {},
        }
        collection_map = {
            "law_corpus": settings.COLLECTION_NAME,
            "company_corpus": settings.COMPANY_COLLECTION_NAME,
        }
        for label, cname in collection_map.items():
            try:
                info = retriever.qdrant.get_collection(cname)
                count = retriever.qdrant.count(cname).count
                result["collections"][label] = {
                    "name": cname,
                    "vector_count": count,
                    "status": "ready",
                    "vector_size": info.config.params.vectors.size if hasattr(info.config.params.vectors, "size") else 768,
                }
            except Exception as e:
                result["collections"][label] = {
                    "name": cname,
                    "vector_count": 0,
                    "status": "unavailable",
                    "error": str(e)[:120],
                }
        return result

    # ── Oturum Hafızası ───────────────────────────────────────────────────────
    @app.get("/memory/{session_id}", tags=["Memory"])
    async def get_memory(session_id: str, gen: LegalGenerator = Depends(get_generator)):
        """Belirtilen oturumun konuşma geçmişini döndürür."""
        history = gen.memory.get_history(session_id)
        return {
            "session_id": session_id,
            "message_count": len(history),
            "history": history,
        }

    # ── Health & Metrics ──────────────────────────────────────────────────────
    @app.get("/health", tags=["Health"])
    async def health():
        """Sunucu ve model yükleme aşamasını döndüren canlı durum endpointi."""
        elapsed = int(_time.monotonic() - _STARTUP_T0)
        rem = _startup_state["estimated_remaining_sec"]
        if not _startup_state["ready"] and rem > 0:
            # Geçen süreye göre kalan tahmini dinamik azalt (minimum 3 sn)
            rem = max(3, rem - min(elapsed, rem - 3))
        return {
            "status": "ok" if _startup_state["ready"] else "warming",
            "ready": _startup_state["ready"],
            "stage": _startup_state["stage"],
            "stage_label": _startup_state["stage_label"],
            "progress": _startup_state["progress"],
            "estimated_remaining_sec": 0 if _startup_state["ready"] else rem,
            "elapsed_sec": elapsed,
            "version": "6.0",
        }

    @app.get("/metrics", tags=["Health"])
    async def metrics(gen: LegalGenerator = Depends(get_generator)):
        """Temel Prometheus text formatında metrikler."""
        total_sessions = len(gen.memory.memory)
        total_questions = sum(
            sum(1 for m in msgs if m["role"] == "user")
            for msgs in gen.memory.memory.values()
        )
        lines = [
            "# HELP lawagent_sessions_total Toplam oturum sayısı",
            "# TYPE lawagent_sessions_total gauge",
            f"lawagent_sessions_total {total_sessions}",
            "# HELP lawagent_questions_total Toplam soru sayısı",
            "# TYPE lawagent_questions_total counter",
            f"lawagent_questions_total {total_questions}",
        ]
        return Response(content="\n".join(lines), media_type="text/plain")

    return app
