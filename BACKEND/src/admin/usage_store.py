"""
src/admin/usage_store.py — LLM Token, Model ve Gecikme Metrik Deposu (SQLite)
=============================================================================
Her /ask ve /ask/stream sorusu için:
  - prompt_tokens, completion_tokens, total_tokens
  - kullanılan model(ler)
  - toplam ve LLM gecikme süresi (latency_ms)
bilgilerini hafif bir SQLite veritabanına kaydeder ve Admin Paneli için listeler.
"""

import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.logging import log
from src.config.settings import DATA_DIR

_DB_PATH: Path = DATA_DIR / "llm_usage.db"
_DB_LOCK = threading.Lock()


def _get_conn() -> sqlite3.Connection:
    _DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db() -> None:
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS llm_usage_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    session_id TEXT NOT NULL,
                    client_id TEXT NOT NULL DEFAULT 'lawagent-demo',
                    query TEXT NOT NULL,
                    intent TEXT,
                    model TEXT NOT NULL,
                    prompt_tokens INTEGER NOT NULL DEFAULT 0,
                    completion_tokens INTEGER NOT NULL DEFAULT 0,
                    total_tokens INTEGER NOT NULL DEFAULT 0,
                    latency_ms INTEGER NOT NULL DEFAULT 0,
                    llm_latency_ms INTEGER NOT NULL DEFAULT 0,
                    llm_calls INTEGER NOT NULL DEFAULT 1,
                    filtered INTEGER NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_llm_usage_created_at ON llm_usage_logs(created_at DESC)"
            )
            conn.commit()
        finally:
            conn.close()


_init_db()


def record_usage(
    *,
    session_id: str,
    query: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    total_tokens: int,
    latency_ms: int,
    llm_latency_ms: int = 0,
    llm_calls: int = 1,
    intent: Optional[str] = None,
    client_id: str = "lawagent-demo",
    filtered: bool = False,
) -> None:
    """Tek bir soru-cevap etkileşiminin token ve gecikme metriklerini kaydeder."""
    created_at = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO llm_usage_logs (
                    created_at, session_id, client_id, query, intent, model,
                    prompt_tokens, completion_tokens, total_tokens,
                    latency_ms, llm_latency_ms, llm_calls, filtered
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    created_at,
                    session_id or "default",
                    client_id or "lawagent-demo",
                    query[:1000],
                    intent,
                    model or "unknown",
                    int(prompt_tokens or 0),
                    int(completion_tokens or 0),
                    int(total_tokens or 0),
                    int(latency_ms or 0),
                    int(llm_latency_ms or 0),
                    int(llm_calls or 0),
                    1 if filtered else 0,
                ),
            )
            conn.commit()
        except Exception as e:
            log.warning(f"[UsageStore] Metrik kaydedilemedi: {e}")
        finally:
            conn.close()


def list_usage(limit: int = 50, offset: int = 0) -> Dict[str, Any]:
    """Son soru metriklerini ve özet istatistikleri döndürür."""
    limit = max(1, min(int(limit), 200))
    offset = max(0, int(offset))

    with _DB_LOCK:
        conn = _get_conn()
        try:
            summary_row = conn.execute(
                """
                SELECT
                    COUNT(*) AS total_queries,
                    COALESCE(SUM(prompt_tokens), 0) AS total_prompt_tokens,
                    COALESCE(SUM(completion_tokens), 0) AS total_completion_tokens,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens,
                    COALESCE(AVG(latency_ms), 0) AS avg_latency_ms
                FROM llm_usage_logs
                """
            ).fetchone()

            rows = conn.execute(
                """
                SELECT
                    id, created_at, session_id, client_id, query, intent, model,
                    prompt_tokens, completion_tokens, total_tokens,
                    latency_ms, llm_latency_ms, llm_calls, filtered
                FROM llm_usage_logs
                ORDER BY id DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()

            items: List[Dict[str, Any]] = [
                {
                    "id": r["id"],
                    "created_at": r["created_at"],
                    "session_id": r["session_id"],
                    "client_id": r["client_id"],
                    "query": r["query"],
                    "intent": r["intent"],
                    "model": r["model"],
                    "prompt_tokens": r["prompt_tokens"],
                    "completion_tokens": r["completion_tokens"],
                    "total_tokens": r["total_tokens"],
                    "latency_ms": r["latency_ms"],
                    "llm_latency_ms": r["llm_latency_ms"],
                    "llm_calls": r["llm_calls"],
                    "filtered": bool(r["filtered"]),
                }
                for r in rows
            ]

            return {
                "summary": {
                    "total_queries": int(summary_row["total_queries"]),
                    "total_prompt_tokens": int(summary_row["total_prompt_tokens"]),
                    "total_completion_tokens": int(summary_row["total_completion_tokens"]),
                    "total_tokens": int(summary_row["total_tokens"]),
                    "avg_latency_ms": round(float(summary_row["avg_latency_ms"]), 1),
                },
                "items": items,
                "limit": limit,
                "offset": offset,
            }
        finally:
            conn.close()
