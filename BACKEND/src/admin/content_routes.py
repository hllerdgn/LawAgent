"""
src/admin/content_routes.py — İletişim, Blog ve Çalışma Alanları API Router'ı
===============================================================================
Endpoint'ler:

  İletişim Mesajları (/admin/messages):
    GET    /admin/messages                — Admin: mesajları listele
    PATCH  /admin/messages/{id}/read      — Admin: okundu/okunmadı işaretle
    DELETE /admin/messages/{id}           — Admin: mesaj sil

  Blog (/admin/blog):
    GET    /admin/blog                    — Admin: tüm yazılar
    POST   /admin/blog                    — Admin: yeni yazı
    PATCH  /admin/blog/{id}               — Admin: yazıyı güncelle
    DELETE /admin/blog/{id}               — Admin: yazıyı sil

  Çalışma Alanları (/admin/practice-areas):
    GET    /admin/practice-areas          — Admin: tüm alanlar
    POST   /admin/practice-areas          — Admin: yeni alan
    PATCH  /admin/practice-areas/{id}     — Admin: alanı güncelle
    DELETE /admin/practice-areas/{id}     — Admin: alanı sil

  Public router (prefix yok):
    POST   /contact/submit
    GET    /public/blog
    GET    /public/blog/{slug}
    GET    /public/practice-areas
"""

import re
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field, field_validator

from src.admin.auth import verify_admin_session
from src.admin import content_store
from src.admin.rate_limit import SlidingWindowLimiter, client_key
from src.config.settings import settings

log = logging.getLogger("LawAgent.ContentRoutes")

router = APIRouter(dependencies=[Depends(verify_admin_session)])
public_router = APIRouter()

_contact_limiter = SlidingWindowLimiter(max_calls=5, window_s=10 * 60)


def _sanitize_html(html: str) -> str:
    if not html:
        return ""
    html = re.sub(r"(?is)<script[^>]*>.*?</script>", "", html)
    html = re.sub(r"(?is)<iframe[^>]*>.*?</iframe>", "", html)
    html = re.sub(r"(?is)<object[^>]*>.*?</object>", "", html)
    html = re.sub(r"(?is)<embed[^>]*>", "", html)
    html = re.sub(r"(?is)on\w+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", html)
    html = re.sub(r"(?is)javascript:", "", html)
    return html


def _public_post(post: dict) -> dict:
    out = dict(post)
    out["content"] = _sanitize_html(out.get("content") or "")
    out["excerpt"] = _sanitize_html(out.get("excerpt") or "")
    return out


# ── Pydantic Modeller ─────────────────────────────────────────────────────────

class ContactSubmit(BaseModel):
    name: str = Field(..., max_length=100)
    email: EmailStr
    phone: str = Field(default="", max_length=30)
    subject: str = Field(..., max_length=200)
    message: str = Field(..., min_length=15, max_length=4000)
    website: str = Field(default="", max_length=200, description="Honeypot — boş bırakılmalı")

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("İsim boş olamaz")
        return v.strip()

    @field_validator("subject")
    @classmethod
    def subject_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Konu boş olamaz")
        return v.strip()

    @field_validator("message")
    @classmethod
    def message_min_length(cls, v: str) -> str:
        if len(v.strip()) < 15:
            raise ValueError("Mesaj en az 15 karakter olmalıdır")
        return v.strip()


class BlogPostCreate(BaseModel):
    title: str
    slug: str
    category: str = ""
    status: str = "Taslak"
    excerpt: str = ""
    content: str = ""

    @field_validator("slug")
    @classmethod
    def slug_format(cls, v: str) -> str:
        v = v.strip().lower()
        v = re.sub(r"[^\w-]", "-", v)
        v = re.sub(r"-{2,}", "-", v).strip("-")
        if not v:
            raise ValueError("Geçersiz slug")
        return v

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in ("Yayında", "Taslak"):
            raise ValueError("status 'Yayında' veya 'Taslak' olmalıdır")
        return v


class BlogPostUpdate(BaseModel):
    title: Optional[str] = None
    slug: Optional[str] = None
    category: Optional[str] = None
    status: Optional[str] = None
    excerpt: Optional[str] = None
    content: Optional[str] = None

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in ("Yayında", "Taslak"):
            raise ValueError("status 'Yayında' veya 'Taslak' olmalıdır")
        return v


class PracticeAreaCreate(BaseModel):
    title: str
    slug: str
    description: str = ""
    icon: str = ""
    sort_order: int = 0

    @field_validator("slug")
    @classmethod
    def slug_format(cls, v: str) -> str:
        v = v.strip().lower()
        v = re.sub(r"[^\w-]", "-", v)
        v = re.sub(r"-{2,}", "-", v).strip("-")
        if not v:
            raise ValueError("Geçersiz slug")
        return v


class PracticeAreaUpdate(BaseModel):
    title: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    sort_order: Optional[int] = None


class ReadStatusUpdate(BaseModel):
    read: bool


# ── İletişim Formu (Public, /admin dışında) ───────────────────────────────────

@public_router.post("/contact/submit", summary="İletişim formu gönder", tags=["Contact"])
async def submit_contact(body: ContactSubmit, request: Request):
    """
    Herkese açık endpoint — admin kimlik doğrulaması gerekmez.
    Honeypot doluysa 200 döner ama kayıt yazılmaz.
    """
    if body.website.strip():
        log.info("[Contact] Honeypot tetiklendi, mesaj atıldı.")
        return {"status": "ok", "message": "Mesajınız alındı."}

    _contact_limiter.check(f"contact:{client_key(request)}")
    try:
        content_store.purge_expired_messages(getattr(settings, "CONTACT_RETENTION_DAYS", 90))
        msg = content_store.create_message(
            name=body.name,
            email=str(body.email),
            phone=body.phone,
            subject=body.subject,
            message=body.message,
        )
        log.info(f"[Contact] Yeni mesaj: id={msg['id']}, from={body.email}")
        return {"status": "ok", "message": "Mesajınız alındı.", "id": msg["id"]}
    except Exception as e:
        log.error(f"[Contact] Kayıt hatası: {e}")
        raise HTTPException(status_code=500, detail="Mesaj kaydedilemedi.")


# ── Mesajlar (Admin) ──────────────────────────────────────────────────────────

@router.get("/messages", summary="Mesajları listele", tags=["Messages"])
async def list_messages(
    unread_only: bool = Query(default=False, description="Sadece okunmamışlar"),
    _: str = Depends(verify_admin_session),
):
    messages = content_store.list_messages(unread_only=unread_only)
    unread_count = sum(1 for m in messages if not m["read"])
    return {"messages": messages, "total": len(messages), "unread": unread_count}


@router.patch("/messages/{message_id}/read", summary="Okundu işaretle", tags=["Messages"])
async def mark_read(
    message_id: str,
    body: ReadStatusUpdate,
    _: str = Depends(verify_admin_session),
):
    msg = content_store.mark_message_read(message_id, read=body.read)
    if not msg:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı.")
    return msg


@router.delete("/messages/{message_id}", summary="Mesaj sil", tags=["Messages"])
async def delete_message(
    message_id: str,
    _: str = Depends(verify_admin_session),
):
    deleted = content_store.delete_message(message_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı.")
    return {"status": "ok", "message": "Mesaj silindi."}


# ── Blog (Admin) ──────────────────────────────────────────────────────────────

@router.get("/blog", summary="Blog yazılarını listele (admin)", tags=["Blog"])
async def list_blog_posts(
    status: Optional[str] = Query(default=None, description="'Yayında' veya 'Taslak'"),
    _: str = Depends(verify_admin_session),
):
    posts = content_store.list_posts(status=status)
    return {"posts": posts, "total": len(posts)}


@router.post("/blog", summary="Yeni blog yazısı oluştur", tags=["Blog"])
async def create_blog_post(body: BlogPostCreate, _: str = Depends(verify_admin_session)):
    try:
        post = content_store.create_post(
            title=body.title,
            slug=body.slug,
            category=body.category,
            status=body.status,
            excerpt=body.excerpt,
            content=body.content,
        )
        log.info(f"[Blog] Yeni yazı: id={post['id']}, slug={post['slug']}")
        return post
    except Exception as e:
        if "UNIQUE constraint failed" in str(e):
            raise HTTPException(status_code=409, detail=f"'{body.slug}' slug'ı zaten mevcut.")
        raise HTTPException(status_code=500, detail="Yazı oluşturulamadı.")


@router.patch("/blog/{post_id}", summary="Blog yazısını güncelle", tags=["Blog"])
async def update_blog_post(
    post_id: str,
    body: BlogPostUpdate,
    _: str = Depends(verify_admin_session),
):
    existing = content_store.get_post(post_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Yazı bulunamadı.")
    try:
        updated = content_store.update_post(post_id, **body.model_dump(exclude_none=True))
        return updated
    except Exception as e:
        if "UNIQUE constraint failed" in str(e):
            raise HTTPException(status_code=409, detail="Bu slug zaten kullanımda.")
        raise HTTPException(status_code=500, detail="Yazı güncellenemedi.")


@router.delete("/blog/{post_id}", summary="Blog yazısını sil", tags=["Blog"])
async def delete_blog_post(post_id: str, _: str = Depends(verify_admin_session)):
    deleted = content_store.delete_post(post_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Yazı bulunamadı.")
    return {"status": "ok", "message": "Yazı silindi."}


# ── Blog (Public) ─────────────────────────────────────────────────────────────

@public_router.get("/public/blog", summary="Yayındaki blog yazıları", tags=["Public"])
async def public_blog():
    posts = [_public_post(p) for p in content_store.list_posts(status="Yayında")]
    return {"posts": posts, "total": len(posts)}


@public_router.get("/public/blog/{slug}", summary="Tek blog yazısı", tags=["Public"])
async def public_blog_post(slug: str):
    posts = content_store.list_posts(status="Yayında")
    post = next((p for p in posts if p["slug"] == slug), None)
    if not post:
        raise HTTPException(status_code=404, detail="Yazı bulunamadı.")
    return _public_post(post)


# ── Çalışma Alanları (Admin) ──────────────────────────────────────────────────

@router.get("/practice-areas", summary="Çalışma alanlarını listele (admin)", tags=["PracticeAreas"])
async def list_practice_areas(_: str = Depends(verify_admin_session)):
    areas = content_store.list_practice_areas()
    return {"areas": areas, "total": len(areas)}


@router.post("/practice-areas", summary="Yeni çalışma alanı oluştur", tags=["PracticeAreas"])
async def create_practice_area(body: PracticeAreaCreate, _: str = Depends(verify_admin_session)):
    try:
        area = content_store.create_practice_area(
            title=body.title,
            slug=body.slug,
            description=body.description,
            icon=body.icon,
            sort_order=body.sort_order,
        )
        return area
    except Exception as e:
        if "UNIQUE constraint failed" in str(e):
            raise HTTPException(status_code=409, detail=f"'{body.slug}' slug'ı zaten mevcut.")
        raise HTTPException(status_code=500, detail="Çalışma alanı oluşturulamadı.")


@router.patch("/practice-areas/{area_id}", summary="Çalışma alanını güncelle", tags=["PracticeAreas"])
async def update_practice_area(
    area_id: str,
    body: PracticeAreaUpdate,
    _: str = Depends(verify_admin_session),
):
    existing = content_store.get_practice_area(area_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Çalışma alanı bulunamadı.")
    updated = content_store.update_practice_area(area_id, **body.model_dump(exclude_none=True))
    return updated


@router.delete("/practice-areas/{area_id}", summary="Çalışma alanını sil", tags=["PracticeAreas"])
async def delete_practice_area(area_id: str, _: str = Depends(verify_admin_session)):
    deleted = content_store.delete_practice_area(area_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Çalışma alanı bulunamadı.")
    return {"status": "ok", "message": "Çalışma alanı silindi."}


# ── Çalışma Alanları (Public) ─────────────────────────────────────────────────

@public_router.get("/public/practice-areas", summary="Çalışma alanları (herkese açık)", tags=["Public"])
async def public_practice_areas():
    areas = content_store.list_practice_areas()
    return {"areas": areas, "total": len(areas)}


@public_router.get("/public/stats", summary="Kamu sayfası canlı istatistikleri", tags=["Public"])
async def public_stats():
    areas = content_store.list_practice_areas()
    indexed_articles = 2837
    try:
        from src.generator import _retriever_instance
        if _retriever_instance and getattr(_retriever_instance, "corpus", None):
            count = len(_retriever_instance.corpus)
            if count > 0:
                indexed_articles = count
    except Exception:
        pass

    p50_latency_ms = 28
    try:
        from src.admin.usage_store import list_usage
        usage = list_usage(limit=100, offset=0)
        latencies = sorted(
            int(item["latency_ms"])
            for item in usage.get("items", [])
            if item.get("latency_ms", 0) > 0
        )
        if latencies:
            p50_latency_ms = latencies[len(latencies) // 2]
    except Exception:
        pass

    return {
        "practice_areas_count": len(areas),
        "indexed_articles": indexed_articles,
        "p50_latency_ms": p50_latency_ms,
    }
