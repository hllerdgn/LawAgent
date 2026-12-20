"""SQLite-backed RAG pipeline tracing for the admin panel."""

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.logging import log
from src.config.settings import DATA_DIR


_DB_PATH: Path = DATA_DIR / "rag_traces.db"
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
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS rag_traces (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    finished_at TEXT,
                    session_id TEXT NOT NULL,
                    client_id TEXT NOT NULL,
                    original_query TEXT NOT NULL,
                    rewritten_query TEXT,
                    route TEXT,
                    intent TEXT,
                    status TEXT NOT NULL DEFAULT 'running',
                    answer TEXT,
                    grounded INTEGER,
                    filtered INTEGER NOT NULL DEFAULT 0,
                    total_ms INTEGER NOT NULL DEFAULT 0,
                    metadata_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS rag_trace_steps (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    trace_id TEXT NOT NULL,
                    step_index INTEGER NOT NULL,
                    name TEXT NOT NULL,
                    status TEXT NOT NULL,
                    input_json TEXT NOT NULL DEFAULT '{}',
                    output_json TEXT NOT NULL DEFAULT '{}',
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(trace_id) REFERENCES rag_traces(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS rag_trace_chunks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    trace_id TEXT NOT NULL,
                    stage TEXT NOT NULL,
                    rank INTEGER NOT NULL,
                    chunk_id TEXT,
                    source TEXT,
                    law TEXT,
                    article_no TEXT,
                    decision_id TEXT,
                    filename TEXT,
                    text TEXT,
                    dense_score REAL,
                    bm25_score REAL,
                    hybrid_score REAL,
                    cross_score REAL,
                    final_score REAL,
                    boost_details_json TEXT NOT NULL DEFAULT '{}',
                    selected INTEGER NOT NULL DEFAULT 0,
                    rejection_reason TEXT,
                    FOREIGN KEY(trace_id) REFERENCES rag_traces(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_rag_traces_created ON rag_traces(created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_rag_steps_trace ON rag_trace_steps(trace_id, step_index);
                CREATE INDEX IF NOT EXISTS idx_rag_chunks_trace ON rag_trace_chunks(trace_id, stage, rank);
                """
            )
            conn.commit()
        finally:
            conn.close()


_init_db()


def _json(value: Any) -> str:
    try:
        return json.dumps(value if value is not None else {}, ensure_ascii=False)
    except Exception:
        return "{}"


def start_trace(session_id: str, client_id: str, query: str) -> str:
    trace_id = str(uuid.uuid4())
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.execute(
                """
                INSERT INTO rag_traces (
                    id, created_at, session_id, client_id, original_query, status
                ) VALUES (?, ?, ?, ?, ?, 'running')
                """,
                (
                    trace_id,
                    datetime.now(timezone.utc).isoformat(),
                    session_id or "default",
                    client_id or "lawagent-demo",
                    query[:500],
                ),
            )
            conn.commit()
        finally:
            conn.close()
    return trace_id


def update_trace(trace_id: str, **fields: Any) -> None:
    allowed = {
        "rewritten_query",
        "route",
        "intent",
        "status",
        "answer",
        "grounded",
        "filtered",
        "total_ms",
        "metadata_json",
        "finished_at",
    }
    updates = {key: value for key, value in fields.items() if key in allowed}
    if not updates:
        return
    if "metadata_json" in updates and not isinstance(updates["metadata_json"], str):
        updates["metadata_json"] = _json(updates["metadata_json"])
    set_clause = ", ".join(f"{key} = ?" for key in updates)
    values = list(updates.values()) + [trace_id]
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.execute(f"UPDATE rag_traces SET {set_clause} WHERE id = ?", values)
            conn.commit()
        finally:
            conn.close()


def add_step(
    trace_id: str,
    name: str,
    status: str,
    input_data: Optional[Dict[str, Any]] = None,
    output_data: Optional[Dict[str, Any]] = None,
    duration_ms: int = 0,
) -> None:
    with _DB_LOCK:
        conn = _get_conn()
        try:
            row = conn.execute(
                "SELECT COALESCE(MAX(step_index), -1) + 1 FROM rag_trace_steps WHERE trace_id = ?",
                (trace_id,),
            ).fetchone()
            step_index = int(row[0])
            conn.execute(
                """
                INSERT INTO rag_trace_steps (
                    trace_id, step_index, name, status, input_json, output_json,
                    duration_ms, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    trace_id,
                    step_index,
                    name,
                    status,
                    _json(input_data),
                    _json(output_data),
                    max(0, int(duration_ms)),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            conn.commit()
        finally:
            conn.close()


def add_chunks(trace_id: str, stage: str, chunks: List[Dict[str, Any]], selected_ids: Optional[List[str]] = None) -> None:
    selected = set(selected_ids or [])
    with _DB_LOCK:
        conn = _get_conn()
        try:
            conn.execute(
                "DELETE FROM rag_trace_chunks WHERE trace_id = ? AND stage = ?",
                (trace_id, stage),
            )
            for rank, chunk in enumerate(chunks, start=1):
                chunk_id = str(chunk.get("chunk_id") or "")
                conn.execute(
                    """
                    INSERT INTO rag_trace_chunks (
                        trace_id, stage, rank, chunk_id, source, law, article_no,
                        decision_id, filename, text, dense_score, bm25_score,
                        hybrid_score, cross_score, final_score, boost_details_json,
                        selected, rejection_reason
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        trace_id,
                        stage,
                        rank,
                        chunk_id,
                        str(chunk.get("source") or ""),
                        str(chunk.get("law") or ""),
                        str(chunk.get("article_no") or ""),
                        str(chunk.get("decision_id") or ""),
                        str(chunk.get("filename") or ""),
                        str(chunk.get("text") or "")[:1500],
                        _optional_float(chunk.get("dense_score")),
                        _optional_float(chunk.get("bm25_score")),
                        _optional_float(chunk.get("skor")),
                        _optional_float(chunk.get("cross_score")),
                        _optional_float(chunk.get("final_score") or chunk.get("skor") or chunk.get("cross_score")),
                        _json(chunk.get("boost_details") or {}),
                        1 if chunk_id in selected or chunk.get("selected") else 0,
                        str(chunk.get("rejection_reason") or ""),
                    ),
                )
            conn.commit()
        finally:
            conn.close()


def _optional_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def finalize_trace(
    trace_id: str,
    answer: str,
    status: str = "completed",
    grounded: Optional[bool] = None,
    filtered: bool = False,
    total_ms: int = 0,
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    update_trace(
        trace_id,
        status=status,
        answer=answer[:5000],
        grounded=(1 if grounded else 0) if grounded is not None else None,
        filtered=1 if filtered else 0,
        total_ms=max(0, int(total_ms)),
        metadata_json=metadata or {},
        finished_at=datetime.now(timezone.utc).isoformat(),
    )


def list_traces(limit: int = 50, offset: int = 0) -> Dict[str, Any]:
    limit = max(1, min(int(limit), 200))
    offset = max(0, int(offset))
    with _DB_LOCK:
        conn = _get_conn()
        try:
            count_row = conn.execute("SELECT COUNT(*) AS total FROM rag_traces").fetchone()
            rows = conn.execute(
                """
                SELECT id, created_at, finished_at, session_id, client_id,
                       original_query, rewritten_query, route, intent, status,
                       grounded, filtered, total_ms
                FROM rag_traces
                ORDER BY created_at DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()
            items = [dict(row) for row in rows]
            return {
                "items": items,
                "total": int(count_row["total"]),
                "limit": limit,
                "offset": offset,
            }
        finally:
            conn.close()


def get_trace(trace_id: str) -> Optional[Dict[str, Any]]:
    with _DB_LOCK:
        conn = _get_conn()
        try:
            row = conn.execute("SELECT * FROM rag_traces WHERE id = ?", (trace_id,)).fetchone()
            if row is None:
                return None
            trace = dict(row)
            try:
                trace["metadata"] = json.loads(trace.pop("metadata_json") or "{}")
            except Exception:
                trace["metadata"] = {}

            steps = conn.execute(
                """
                SELECT name, status, input_json, output_json, duration_ms, step_index
                FROM rag_trace_steps
                WHERE trace_id = ?
                ORDER BY step_index ASC
                """,
                (trace_id,),
            ).fetchall()
            trace["steps"] = []
            for step in steps:
                item = dict(step)
                item["input"] = _parse_json(item.pop("input_json"))
                item["output"] = _parse_json(item.pop("output_json"))
                trace["steps"].append(item)

            chunks = conn.execute(
                """
                SELECT stage, rank, chunk_id, source, law, article_no, decision_id,
                       filename, text, dense_score, bm25_score, hybrid_score,
                       cross_score, final_score, boost_details_json, selected,
                       rejection_reason
                FROM rag_trace_chunks
                WHERE trace_id = ?
                ORDER BY stage ASC, rank ASC
                """,
                (trace_id,),
            ).fetchall()
            trace["chunks"] = []
            for chunk in chunks:
                item = dict(chunk)
                item["boost_details"] = _parse_json(item.pop("boost_details_json"))
                item["selected"] = bool(item["selected"])
                trace["chunks"].append(item)
            return trace
        except Exception as exc:
            log.exception(f"[TraceStore] Trace okunamadı: {exc}")
            return None
        finally:
            conn.close()


def _parse_json(value: str) -> Any:
    try:
        return json.loads(value or "{}")
    except Exception:
        return {}
