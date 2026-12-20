"""
src/admin/rag_routes.py -- RAG Konfigurasyon ve Test API Router
==============================================================
Endpoint'ler:
  GET   /admin/rag/config        -- Mevcut retrieval + generation ayarlarini dondur
  PATCH /admin/rag/config        -- Ayarlari runtime'da guncelle (restart gerektirmez)
  POST  /admin/rag/config/reset  -- Varsayilanlara donus
  POST  /admin/rag/test          -- Verilen sorgu icin retrieval/generation testi
  GET   /admin/rag/models        -- Kullanilabilir Groq model listesi
"""

import os
import time
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from src.admin.auth import verify_admin_session
from src.config.settings import settings

log = logging.getLogger("LawAgent.RagRoutes")
router = APIRouter()

# Runtime override deposu (in-memory; restart'ta sifirlanir)
_rag_overrides: Dict[str, Any] = {}


def get_rag_overrides() -> Dict[str, Any]:
    return _rag_overrides


# Pydantic schemalar
class RagConfig(BaseModel):
    top_k_dense: int
    top_k_bm25: int
    final_k: int
    default_ask_k: int
    alpha_default: float
    alpha_exact: float
    alpha_semantic: float
    diversity_penalty: float
    boost_madde: float
    boost_ictihat: float
    boost_kanun: float
    min_relevance_score: float
    reranker_top_k: int
    enable_cross_rerank: bool
    enable_hyde: bool
    groq_model: str
    llm_temperature: float
    llm_max_tokens: int


class RagConfigPatch(BaseModel):
    top_k_dense: Optional[int] = None
    top_k_bm25: Optional[int] = None
    final_k: Optional[int] = None
    default_ask_k: Optional[int] = None
    alpha_default: Optional[float] = None
    alpha_exact: Optional[float] = None
    alpha_semantic: Optional[float] = None
    diversity_penalty: Optional[float] = None
    boost_madde: Optional[float] = None
    boost_ictihat: Optional[float] = None
    boost_kanun: Optional[float] = None
    min_relevance_score: Optional[float] = None
    reranker_top_k: Optional[int] = None
    enable_cross_rerank: Optional[bool] = None
    enable_hyde: Optional[bool] = None
    groq_model: Optional[str] = None
    llm_temperature: Optional[float] = None
    llm_max_tokens: Optional[int] = None


class RagTestRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    k: int = Field(default=7, ge=1, le=20)
    include_generation: bool = Field(default=False)


def _current_config() -> RagConfig:
    ov = _rag_overrides
    return RagConfig(
        top_k_dense=ov.get("TOP_K_DENSE", settings.TOP_K_DENSE),
        top_k_bm25=ov.get("TOP_K_BM25", settings.TOP_K_BM25),
        final_k=ov.get("FINAL_K", settings.FINAL_K),
        default_ask_k=ov.get("DEFAULT_ASK_K", settings.DEFAULT_ASK_K),
        alpha_default=ov.get("ALPHA_DEFAULT", settings.ALPHA_DEFAULT),
        alpha_exact=ov.get("ALPHA_EXACT", settings.ALPHA_EXACT),
        alpha_semantic=ov.get("ALPHA_SEMANTIC", settings.ALPHA_SEMANTIC),
        diversity_penalty=ov.get("DIVERSITY_PENALTY", settings.DIVERSITY_PENALTY),
        boost_madde=ov.get("BOOST_MADDE", settings.BOOST_MADDE),
        boost_ictihat=ov.get("BOOST_ICTIHAT", settings.BOOST_ICTIHAT),
        boost_kanun=ov.get("BOOST_KANUN", settings.BOOST_KANUN),
        min_relevance_score=ov.get("MIN_RELEVANCE_SCORE", settings.MIN_RELEVANCE_SCORE),
        reranker_top_k=ov.get("RERANKER_TOP_K", settings.RERANKER_TOP_K),
        enable_cross_rerank=ov.get("ENABLE_CROSS_RERANK", settings.ENABLE_CROSS_RERANK),
        enable_hyde=os.environ.get("ENABLE_HYDE", "false").lower() == "true",
        groq_model=ov.get("GROQ_MODEL", settings.GROQ_MODEL),
        llm_temperature=ov.get("LLM_TEMPERATURE", settings.LLM_TEMPERATURE),
        llm_max_tokens=ov.get("LLM_MAX_TOKENS", settings.LLM_MAX_TOKENS),
    )


def _apply_overrides_to_settings(ov: Dict[str, Any]) -> None:
    attrs = [
        "TOP_K_DENSE","TOP_K_BM25","FINAL_K","DEFAULT_ASK_K",
        "ALPHA_DEFAULT","ALPHA_EXACT","ALPHA_SEMANTIC","DIVERSITY_PENALTY",
        "BOOST_MADDE","BOOST_ICTIHAT","BOOST_KANUN","MIN_RELEVANCE_SCORE",
        "RERANKER_TOP_K","ENABLE_CROSS_RERANK","GROQ_MODEL","LLM_TEMPERATURE","LLM_MAX_TOKENS",
    ]
    for attr in attrs:
        if attr in ov:
            try:
                object.__setattr__(settings, attr, ov[attr])
            except Exception:
                pass
    if "ENABLE_HYDE" in ov:
        os.environ["ENABLE_HYDE"] = "true" if ov["ENABLE_HYDE"] else "false"
    if "ENABLE_CROSS_RERANK" in ov:
        os.environ["ENABLE_CROSS_RERANK"] = "true" if ov["ENABLE_CROSS_RERANK"] else "false"


@router.get("/rag/config", summary="RAG konfigurasyonunu getir")
async def get_rag_config(_: str = Depends(verify_admin_session)):
    return _current_config()


@router.patch("/rag/config", summary="RAG konfigurasyonunu guncelle")
async def update_rag_config(patch: RagConfigPatch, _: str = Depends(verify_admin_session)):
    field_to_key = {
        "top_k_dense":"TOP_K_DENSE","top_k_bm25":"TOP_K_BM25","final_k":"FINAL_K",
        "default_ask_k":"DEFAULT_ASK_K","alpha_default":"ALPHA_DEFAULT","alpha_exact":"ALPHA_EXACT",
        "alpha_semantic":"ALPHA_SEMANTIC","diversity_penalty":"DIVERSITY_PENALTY",
        "boost_madde":"BOOST_MADDE","boost_ictihat":"BOOST_ICTIHAT","boost_kanun":"BOOST_KANUN",
        "min_relevance_score":"MIN_RELEVANCE_SCORE","reranker_top_k":"RERANKER_TOP_K",
        "enable_cross_rerank":"ENABLE_CROSS_RERANK","enable_hyde":"ENABLE_HYDE",
        "groq_model":"GROQ_MODEL","llm_temperature":"LLM_TEMPERATURE","llm_max_tokens":"LLM_MAX_TOKENS",
    }
    updated = {}
    for field, key in field_to_key.items():
        val = getattr(patch, field, None)
        if val is not None:
            _rag_overrides[key] = val
            updated[field] = val
    if not updated:
        raise HTTPException(status_code=400, detail="Guncellenecek alan belirtilmedi.")
    _apply_overrides_to_settings(_rag_overrides)
    log.info(f"[RAG Config] Runtime guncelleme: {updated}")
    return {"status": "ok", "updated": updated, "config": _current_config()}


@router.post("/rag/config/reset", summary="RAG konfigurasyonunu sifirla")
async def reset_rag_config(_: str = Depends(verify_admin_session)):
    _rag_overrides.clear()
    for env_key in ["ENABLE_HYDE", "ENABLE_CROSS_RERANK"]:
        os.environ.pop(env_key, None)
    log.info("[RAG Config] Tum override'lar sifirlandı.")
    return {"status": "ok", "message": "Varsayilan ayarlara donuldu.", "config": _current_config()}


@router.post("/rag/test", summary="Retrieval/Generation testi")
async def test_rag(req: RagTestRequest, _: str = Depends(verify_admin_session)):
    from src.generator import get_retriever, get_generator, _CURRENT_WORKING_MODEL

    retriever = get_retriever()
    t0 = time.perf_counter()
    try:
        chunks = await run_in_threadpool(retriever.retrieve, req.query, req.k)
    except Exception as e:
        log.exception(f"[RAG Test] Retrieval hatasi: {e}")
        raise HTTPException(status_code=500, detail=f"Retrieval hatasi: {e}")
    retrieval_ms = round((time.perf_counter() - t0) * 1000, 1)

    safe_chunks = []
    for c in (chunks or []):
        skor_raw = c.get("skor") if c.get("skor") is not None else c.get("cross_score", 0.0)
        dense_raw = c.get("dense_score", 0.0)
        bm25_raw = c.get("bm25_score", 0.0)

        safe_chunks.append({
            "chunk_id": str(c.get("chunk_id", "")),
            "text": (c.get("text") or "")[:300],
            "law": str(c.get("law") or ""),
            "article_no": str(c.get("article_no", "") if c.get("article_no") is not None else ""),
            "source": str(c.get("source") or ""),
            "decision_id": str(c.get("decision_id") or ""),
            "skor": round(float(skor_raw or 0.0), 4),
            "dense_score": round(float(dense_raw or 0.0), 4),
            "bm25_score": round(float(bm25_raw or 0.0), 4),
        })

    answer = None
    generation_ms = None
    model_used = None
    if req.include_generation:
        gen = get_generator()
        t1 = time.perf_counter()
        try:
            result = await run_in_threadpool(gen.generate, req.query, "admin_test", req.k)
            answer = result.get("answer", "")
            from src.generator import _CURRENT_WORKING_MODEL as _cwm
            model_used = _cwm
        except Exception as e:
            log.exception(f"[RAG Test] Generation hatasi: {e}")
            answer = f"Yanit uretme hatasi: {e}"
        generation_ms = round((time.perf_counter() - t1) * 1000, 1)

    return {
        "query": req.query,
        "k": req.k,
        "chunks": safe_chunks,
        "retrieval_ms": retrieval_ms,
        "answer": answer,
        "generation_ms": generation_ms,
        "model_used": model_used,
    }


@router.get("/rag/models", summary="Kullanilabilir Groq modelleri")
async def get_available_models(_: str = Depends(verify_admin_session)):
    from src.generator import GROQ_CANDIDATE_MODELS, _CURRENT_WORKING_MODEL, MODEL_NAME
    return {
        "active_model": _CURRENT_WORKING_MODEL,
        "current_model_name": MODEL_NAME,
        "candidate_models": GROQ_CANDIDATE_MODELS,
        "configured_model": settings.GROQ_MODEL,
    }


@router.get("/rag/usage", summary="Soru bazli LLM token, model ve gecikme metrikleri")
async def get_rag_usage(
    limit: int = 50,
    offset: int = 0,
    _: str = Depends(verify_admin_session),
):
    from src.admin.usage_store import list_usage
    return await run_in_threadpool(list_usage, limit, offset)


@router.get("/rag/traces", summary="RAG pipeline trace kayitlarini listele")
async def get_rag_traces(
    limit: int = 50,
    offset: int = 0,
    _: str = Depends(verify_admin_session),
):
    from src.admin.trace_store import list_traces
    return await run_in_threadpool(list_traces, limit, offset)


@router.get("/rag/traces/{trace_id}", summary="RAG pipeline trace detayini getir")
async def get_rag_trace_detail(
    trace_id: str,
    _: str = Depends(verify_admin_session),
):
    from src.admin.trace_store import get_trace
    trace = await run_in_threadpool(get_trace, trace_id)
    if trace is None:
        raise HTTPException(status_code=404, detail="RAG trace bulunamadi.")
    return trace


@router.post("/rag/traces/{trace_id}/replay", summary="Bir sorguyu mevcut RAG ayarlariyla yeniden calistir")
async def replay_rag_trace(
    trace_id: str,
    _: str = Depends(verify_admin_session),
):
    from src.admin.trace_store import get_trace
    trace = await run_in_threadpool(get_trace, trace_id)
    if trace is None:
        raise HTTPException(status_code=404, detail="RAG trace bulunamadi.")

    from src.generator import get_retriever
    retriever = get_retriever()
    diagnostics: Dict[str, Any] = {}
    try:
        chunks = await run_in_threadpool(
            retriever.retrieve,
            trace["rewritten_query"] or trace["original_query"],
            7,
            None,
            diagnostics,
        )
    except Exception as exc:
        log.exception(f"[RAG Replay] Retrieval hatasi: {exc}")
        raise HTTPException(status_code=500, detail=f"Retrieval hatasi: {exc}")

    return {
        "trace_id": trace_id,
        "query": trace["rewritten_query"] or trace["original_query"],
        "diagnostics": diagnostics,
        "chunks": [
            {
                "chunk_id": c.get("chunk_id"),
                "law": c.get("law"),
                "article_no": c.get("article_no"),
                "source": c.get("source"),
                "decision_id": c.get("decision_id"),
                "text": (c.get("text") or "")[:500],
                "skor": c.get("skor"),
                "dense_score": c.get("dense_score"),
                "bm25_score": c.get("bm25_score"),
                "cross_score": c.get("cross_score"),
                "boost_details": c.get("boost_details") or {},
            }
            for c in chunks
        ],
    }
