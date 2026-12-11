"""
config/settings.py — LawAgent AI Merkezi Konfigürasyon
======================================================
Tüm ortam değişkenleri, ağırlıklar, eşikler ve model ayarları
tek merkezde Pydantic BaseSettings ile yönetilir.

Faydaları:
  - Tip doğrulama + startup'ta fail-fast (zorunlu değişken eksikse)
  - .env otomatik yükleme
  - IDE otomatik tamamlama
"""

import warnings
from pathlib import Path
import os
from typing import List, Optional

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
BASE_DIR = _BACKEND_DIR
DATA_DIR = Path(os.getenv("DATA_DIR", BASE_DIR / "data")).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    """Uygulama genel ayarları — .env ve ortam değişkenlerinden otomatik yüklenir."""

    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",       # Tanımsız env var'ları sessizce yoksay
        case_sensitive=True,
    )

    # ── Ortam ve Port ────────────────────────────────────────────────────────
    ENV: str = "production"
    PORT: int = 7860
    ALLOWED_ORIGINS: List[str] = ["*"]

    # ── LLM (Groq) Ayarları ──────────────────────────────────────────────────
    GROQ_API_KEY: str = ""              # Boşsa uygulama LLM çağrısı yapamaz
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    LLM_TEMPERATURE: float = 0.1
    LLM_MAX_TOKENS: int = 2500

    # ── Qdrant Vektör Veritabanı ─────────────────────────────────────────────
    QDRANT_URL: Optional[str] = None
    QDRANT_API_KEY: Optional[str] = None
    QDRANT_LOCAL_URL: str = "http://localhost:6333"
    COLLECTION_NAME: str = "lawagent_mursit"
    SITE_COLLECTION_NAME: str = "site_corpus"
    COMPANY_COLLECTION_NAME: str = "company_corpus"

    # ── Retrieval ve Ağırlık Ayarları ─────────────────────────────────────────
    TOP_K_DENSE: int = 200
    TOP_K_BM25: int = 200
    FINAL_K: int = 15
    DEFAULT_ASK_K: int = 7
    MAX_SAME_ARTICLE: int = 1

    # Hibrit Fusion Katsayıları
    ALPHA_DEFAULT: float = 0.68
    ALPHA_EXACT: float = 0.45
    ALPHA_SEMANTIC: float = 0.72
    ALPHA_SAME_LAW_BOOST: float = 0.10
    SAME_LAW_DENSE_THRESHOLD: int = 40
    DIVERSITY_PENALTY: float = 0.05

    # Boosting Katsayıları
    BOOST_MADDE: float = 35.0
    BOOST_ICTIHAT: float = 6.0
    BOOST_KANUN: float = 6.0
    HYDE_WEIGHT: float = 0.80

    # Eşik Değerleri
    MIN_RELEVANCE_SCORE: float = 0.15
    MIN_FALLBACK_SCORE: float = 0.25

    # ── Cross-Encoder Reranker ───────────────────────────────────────────────
    ENABLE_CROSS_RERANK: bool = True
    RERANKER_MODEL: str = "BAAI/bge-reranker-base"
    RERANKER_FALLBACK: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    RERANKER_TOP_K: int = 30
    RERANKER_MAX_DOC_CHARS: int = 512
    RERANKER_DEVICE: str = "cpu"

    # ── Güvenlik & Google OAuth ───────────────────────────────────────────────
    ADMIN_EMAIL: str = ""
    JWT_SECRET: str = ""
    SESSION_SECRET: str = ""
    COOKIE_SECURE: Optional[bool] = None   # None ise (ENV == 'production') otomatik alınır
    FRONTEND_URL: str = "http://localhost:5173"
    GOOGLE_REDIRECT_URI: Optional[str] = None
    ADMIN_API_KEY: Optional[str] = None   # Geriye dönük uyumluluk için (kullanımdan kalktı)
    CONTACT_RETENTION_DAYS: int = 90      # KVKK: iletişim mesajı saklama süresi

    # ── Monitoring ────────────────────────────────────────────────────────────
    SENTRY_DSN: Optional[str] = None      # Sentry error tracking DSN

    # ── Validators ───────────────────────────────────────────────────────────

    @model_validator(mode="after")
    def validate_production_config(self) -> "Settings":
        """Production ortamında gevşek konfigürasyonlar için uyarı üretir."""
        if self.ENV == "production":
            if self.ALLOWED_ORIGINS == ["*"]:
                warnings.warn(
                    "[Security] ALLOWED_ORIGINS='*' — production'da "
                    "ALLOWED_ORIGINS env var'ını whitelist ile ayarlamanız önerilir.",
                    UserWarning,
                    stacklevel=2,
                )
            if not self.ADMIN_EMAIL:
                warnings.warn(
                    "[Security] ADMIN_EMAIL ayarlanmamış — admin paneli girişi yapılamayacak.",
                    UserWarning,
                    stacklevel=2,
                )
            if not self.JWT_SECRET:
                warnings.warn(
                    "[Security] JWT_SECRET ayarlanmamış — JWT oturum token'ları imzalanamaz.",
                    UserWarning,
                    stacklevel=2,
                )
            if not self.SESSION_SECRET:
                warnings.warn(
                    "[Security] SESSION_SECRET ayarlanmamış — SessionMiddleware güvensiz.",
                    UserWarning,
                    stacklevel=2,
                )
            if not os.getenv("GOOGLE_CLIENT_ID") or not os.getenv("GOOGLE_CLIENT_SECRET"):
                warnings.warn(
                    "[Security] GOOGLE_CLIENT_ID/SECRET ayarlanmamış — Google OAuth çalışmayacak.",
                    UserWarning,
                    stacklevel=2,
                )
            if not self.GROQ_API_KEY:
                warnings.warn(
                    "[Config] GROQ_API_KEY ayarlanmamış — LLM çağrıları başarısız olacak.",
                    UserWarning,
                    stacklevel=2,
                )
        return self

    # ── Hesaplanmış Dosya Yolları (env'den değil, _BACKEND_DIR'dan) ──────────

    @property
    def BASE_DIR(self) -> Path:
        return _BACKEND_DIR

    @property
    def DATA_DIR(self) -> Path:
        return _BACKEND_DIR / "src" / "data"

    @property
    def CACHE_PATH(self) -> Path:
        return _BACKEND_DIR / "src" / "data" / "retriever_cache.pkl"

    @property
    def ENRICHED_PATH(self) -> Path:
        return _BACKEND_DIR / "src" / "data" / "chunk_corpus_enriched.json"

    @property
    def CLIENTS_FILE(self) -> Path:
        return _BACKEND_DIR / "src" / "clients.json"

    @property
    def GROQ_FALLBACK_MODELS(self) -> List[str]:
        """Öncelikli Groq modeli başta olmak üzere sıralı fallback listesi."""
        seen: set = set()
        models: List[str] = []
        candidates = [
            self.GROQ_MODEL,
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b",
            "qwen/qwen3.8-27b",
            "allam-2-7b",
        ]
        for m in candidates:
            if m and m not in seen:
                seen.add(m)
                models.append(m)
        return models


# Singleton Settings nesnesi
settings = Settings()
