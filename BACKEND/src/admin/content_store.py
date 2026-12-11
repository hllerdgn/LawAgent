"""
src/admin/content_store.py — İletişim Mesajları, Blog Yazıları ve Çalışma Alanları
===================================================================================
SQLite tabanlı, thread-safe CRUD katmanı.

Tablolar:
  contact_messages  — İletişim formundan gelen mesajlar
  blog_posts        — Blog yazıları (id, title, slug, category, status, content, …)
  practice_areas    — Çalışma alanları (id, title, description, slug, icon, order)
"""

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from src.config.settings import DATA_DIR

DB_PATH = DATA_DIR / "content.db"
_lock = threading.Lock()
_conn: Optional[sqlite3.Connection] = None


# ── Bağlantı & Şema ───────────────────────────────────────────────────────────

def _get_conn() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        _conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        _conn.row_factory = sqlite3.Row
        _conn.execute("PRAGMA journal_mode=WAL")
        _conn.execute("PRAGMA foreign_keys=ON")
        _create_tables(_conn)
        _conn.commit()
    return _conn


def _create_tables(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS contact_messages (
            id          TEXT PRIMARY KEY,
            name        TEXT NOT NULL,
            email       TEXT NOT NULL,
            phone       TEXT DEFAULT '',
            subject     TEXT NOT NULL,
            message     TEXT NOT NULL,
            read        INTEGER NOT NULL DEFAULT 0,
            created_at  TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS blog_posts (
            id          TEXT PRIMARY KEY,
            title       TEXT NOT NULL,
            slug        TEXT NOT NULL UNIQUE,
            category    TEXT NOT NULL DEFAULT '',
            status      TEXT NOT NULL DEFAULT 'Taslak',
            excerpt     TEXT DEFAULT '',
            content     TEXT DEFAULT '',
            views       INTEGER NOT NULL DEFAULT 0,
            created_at  TEXT NOT NULL,
            updated_at  TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS practice_areas (
            id          TEXT PRIMARY KEY,
            title       TEXT NOT NULL,
            description TEXT DEFAULT '',
            slug        TEXT NOT NULL UNIQUE,
            icon        TEXT DEFAULT '',
            sort_order  INTEGER NOT NULL DEFAULT 0,
            created_at  TEXT NOT NULL,
            updated_at  TEXT NOT NULL
        );
    """)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ── Contact Messages ──────────────────────────────────────────────────────────

def create_message(name: str, email: str, phone: str, subject: str, message: str) -> dict:
    mid = str(uuid.uuid4())
    now = _now()
    with _lock:
        conn = _get_conn()
        conn.execute(
            """INSERT INTO contact_messages
               (id, name, email, phone, subject, message, read, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 0, ?)""",
            (mid, name, email, phone, subject, message, now),
        )
        conn.commit()
    return get_message(mid)


def get_message(mid: str) -> Optional[dict]:
    with _lock:
        conn = _get_conn()
        row = conn.execute("SELECT * FROM contact_messages WHERE id = ?", (mid,)).fetchone()
    return dict(row) if row else None


def list_messages(unread_only: bool = False) -> list[dict]:
    with _lock:
        conn = _get_conn()
        if unread_only:
            rows = conn.execute(
                "SELECT * FROM contact_messages WHERE read = 0 ORDER BY created_at DESC"
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM contact_messages ORDER BY created_at DESC"
            ).fetchall()
    return [dict(r) for r in rows]


def mark_message_read(mid: str, read: bool = True) -> Optional[dict]:
    with _lock:
        conn = _get_conn()
        conn.execute(
            "UPDATE contact_messages SET read = ? WHERE id = ?",
            (int(read), mid),
        )
        conn.commit()
    return get_message(mid)


def delete_message(mid: str) -> bool:
    with _lock:
        conn = _get_conn()
        cur = conn.execute("DELETE FROM contact_messages WHERE id = ?", (mid,))
        conn.commit()
    return cur.rowcount > 0


def purge_expired_messages(retention_days: int = 90) -> int:
    """KVKK: saklama süresi dolmuş iletişim mesajlarını siler."""
    if retention_days <= 0:
        return 0
    from datetime import timedelta

    cutoff = (datetime.now(timezone.utc) - timedelta(days=retention_days)).isoformat()
    with _lock:
        conn = _get_conn()
        cur = conn.execute(
            "DELETE FROM contact_messages WHERE created_at < ?",
            (cutoff,),
        )
        conn.commit()
        return cur.rowcount


# ── Blog Posts ────────────────────────────────────────────────────────────────

def _row_to_post(row) -> dict:
    d = dict(row)
    return d


def create_post(
    title: str,
    slug: str,
    category: str = "",
    status: str = "Taslak",
    excerpt: str = "",
    content: str = "",
) -> dict:
    pid = str(uuid.uuid4())
    now = _now()
    with _lock:
        conn = _get_conn()
        conn.execute(
            """INSERT INTO blog_posts
               (id, title, slug, category, status, excerpt, content, views, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""",
            (pid, title, slug, category, status, excerpt, content, now, now),
        )
        conn.commit()
    return get_post(pid)


def get_post(pid: str) -> Optional[dict]:
    with _lock:
        conn = _get_conn()
        row = conn.execute("SELECT * FROM blog_posts WHERE id = ?", (pid,)).fetchone()
    return _row_to_post(row) if row else None


def list_posts(status: Optional[str] = None) -> list[dict]:
    with _lock:
        conn = _get_conn()
        if status:
            rows = conn.execute(
                "SELECT * FROM blog_posts WHERE status = ? ORDER BY created_at DESC", (status,)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM blog_posts ORDER BY created_at DESC"
            ).fetchall()
    return [_row_to_post(r) for r in rows]


def update_post(pid: str, **fields) -> Optional[dict]:
    allowed = {"title", "slug", "category", "status", "excerpt", "content"}
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return get_post(pid)
    updates["updated_at"] = _now()
    set_clause = ", ".join(f"{k} = ?" for k in updates)
    values = list(updates.values()) + [pid]
    with _lock:
        conn = _get_conn()
        conn.execute(f"UPDATE blog_posts SET {set_clause} WHERE id = ?", values)
        conn.commit()
    return get_post(pid)


def delete_post(pid: str) -> bool:
    with _lock:
        conn = _get_conn()
        cur = conn.execute("DELETE FROM blog_posts WHERE id = ?", (pid,))
        conn.commit()
    return cur.rowcount > 0


# ── Practice Areas ────────────────────────────────────────────────────────────

def create_practice_area(
    title: str,
    slug: str,
    description: str = "",
    icon: str = "",
    sort_order: int = 0,
) -> dict:
    aid = str(uuid.uuid4())
    now = _now()
    with _lock:
        conn = _get_conn()
        conn.execute(
            """INSERT INTO practice_areas
               (id, title, slug, description, icon, sort_order, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (aid, title, slug, description, icon, sort_order, now, now),
        )
        conn.commit()
    return get_practice_area(aid)


def get_practice_area(aid: str) -> Optional[dict]:
    with _lock:
        conn = _get_conn()
        row = conn.execute("SELECT * FROM practice_areas WHERE id = ?", (aid,)).fetchone()
    return dict(row) if row else None


def list_practice_areas() -> list[dict]:
    with _lock:
        conn = _get_conn()
        rows = conn.execute(
            "SELECT * FROM practice_areas ORDER BY sort_order ASC, created_at ASC"
        ).fetchall()
    return [dict(r) for r in rows]


def update_practice_area(aid: str, **fields) -> Optional[dict]:
    allowed = {"title", "slug", "description", "icon", "sort_order"}
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return get_practice_area(aid)
    updates["updated_at"] = _now()
    set_clause = ", ".join(f"{k} = ?" for k in updates)
    values = list(updates.values()) + [aid]
    with _lock:
        conn = _get_conn()
        conn.execute(f"UPDATE practice_areas SET {set_clause} WHERE id = ?", values)
        conn.commit()
    return get_practice_area(aid)


def delete_practice_area(aid: str) -> bool:
    with _lock:
        conn = _get_conn()
        cur = conn.execute("DELETE FROM practice_areas WHERE id = ?", (aid,))
        conn.commit()
    return cur.rowcount > 0


def seed_default_practice_areas() -> None:
    """İlk çalıştırmada varsayılan çalışma alanlarını ekle (idempotent)."""
    existing = list_practice_areas()
    if existing:
        return
    defaults = [
        {"title": "Ticaret Hukuku (TTK)", "slug": "ticaret-hukuku",
         "description": "Şirket kuruluşu, birleşme/devralma ve ticari uyuşmazlıklar.",
         "icon": "Briefcase", "sort_order": 1},
        {"title": "İş Hukuku (TBK)", "slug": "is-hukuku",
         "description": "İş sözleşmeleri, işçi-işveren hakları ve arabuluculuk.",
         "icon": "Scale", "sort_order": 2},
        {"title": "Tüketici Hukuku (TKHK)", "slug": "tuketici-hukuku",
         "description": "Ayıplı mal iadesi, mesafeli satış ve Hakem Heyetleri.",
         "icon": "ShieldCheck", "sort_order": 3},
    ]
    for d in defaults:
        create_practice_area(**d)
