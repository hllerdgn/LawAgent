import logging
import os

from qdrant_client import QdrantClient

log = logging.getLogger("LawAgent.QdrantClient")

DEFAULT_LOCAL_QDRANT_URL = "http://localhost:6333"


def get_qdrant_client() -> QdrantClient:
    """
    Öncelik sırası:
    1. QDRANT_URL varsa → Cloud (QDRANT_API_KEY ile birlikte); erişilemezse yerel moda düşer
    2. QDRANT_STORAGE varsa → Local path (Docker/local embedded)
    3. Hiçbiri yoksa → localhost:6333
    """
    qdrant_url = os.getenv("QDRANT_URL")
    qdrant_api_key = os.getenv("QDRANT_API_KEY")

    if qdrant_url:
        try:
            client = QdrantClient(
                url=qdrant_url,
                api_key=qdrant_api_key or None,
                timeout=15,  # Hızlı health-check için kısa timeout
            )
            # Bağlantıyı doğrula — erişilemezse burada hata verir
            client.get_collections()
            log.info(f"[Qdrant] Cloud bağlantısı başarılı: {qdrant_url}")
            # Başarılıysa production timeout ile yeni client döndür
            return QdrantClient(
                url=qdrant_url,
                api_key=qdrant_api_key or None,
                timeout=60,
            )
        except Exception as cloud_err:
            log.warning(
                f"[Qdrant] Cloud bağlantısı başarısız ({cloud_err}), "
                "yerel moda geçiliyor..."
            )

    # Yerel embedded fallback
    local_storage = os.getenv("QDRANT_STORAGE")
    if local_storage:
        log.info(f"[Qdrant] Yerel embedded mod: {local_storage}")
        return QdrantClient(path=local_storage)

    log.info(f"[Qdrant] localhost:6333 moduna geçildi.")
    return QdrantClient(url=os.getenv("QDRANT_LOCAL_URL", DEFAULT_LOCAL_QDRANT_URL))
