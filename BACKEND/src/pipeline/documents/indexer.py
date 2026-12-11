"""
src/admin/indexer.py — Şirket belgelerini company_corpus Qdrant koleksiyonuna indeksler
========================================================================================
"""

import uuid
import logging
from typing import List, Optional

from qdrant_client.http import models as qmodels
from src.pipeline.documents.parser import build_embedding_input

log = logging.getLogger("LawAgent.DocumentIndexer")

VECTOR_SIZE_DEFAULT = 768  # Mursit-Base-TR-Retrieval cikis boyutu


def _doc_point_id(document_id: str, chunk_idx: int) -> int:
    """document_id + chunk indexi ile tekrar-üretilebilir uint64 ID oluştur.

    uuid5.int >> 64 ile elde edilen 64-bit değer işaretsizdir; bazı Qdrant
    sürümleri bunu signed int64 olarak yorumlayıp negatif ID üretir.
    Sonucu 0x7FFFFFFFFFFFFFFF ile maskelerek her zaman pozitif kalmasını sağlarız.
    """
    raw = f"{document_id}::chunk::{chunk_idx}"
    return (uuid.uuid5(uuid.NAMESPACE_DNS, raw).int >> 64) & 0x7FFFFFFFFFFFFFFF


def ensure_company_collection(qdrant_client, collection_name: str, vector_size: int = VECTOR_SIZE_DEFAULT) -> None:
    """Company corpus collection yoksa olustur."""
    try:
        qdrant_client.get_collection(collection_name)
        log.info(f"[Indexer] Collection '{collection_name}' mevcut.")
    except Exception:
        log.info(f"[Indexer] Collection '{collection_name}' olusturuluyor...")
        qdrant_client.create_collection(
            collection_name=collection_name,
            vectors_config=qmodels.VectorParams(
                size=vector_size,
                distance=qmodels.Distance.COSINE,
            ),
        )
        # document_id uzerinden filtreleme icin payload index
        qdrant_client.create_payload_index(
            collection_name=collection_name,
            field_name="document_id",
            field_schema=qmodels.PayloadSchemaType.KEYWORD,
        )
        log.info(f"[Indexer] Collection '{collection_name}' olusturuldu.")


def delete_document_vectors(document_id: str, qdrant_client, collection_name: str) -> int:
    """
    document_id payload filtresiyle collection'daki tum vektorleri sil.
    Overwrite ve silme islemleri icin kullanilir.
    Silinen nokta sayisini dondurur.
    """
    try:
        result = qdrant_client.delete(
            collection_name=collection_name,
            points_selector=qmodels.FilterSelector(
                filter=qmodels.Filter(
                    must=[
                        qmodels.FieldCondition(
                            key="document_id",
                            match=qmodels.MatchValue(value=document_id),
                        )
                    ]
                )
            ),
        )
        log.info(f"[Indexer] document_id='{document_id}' icin vektorler silindi.")
        return 1  # Qdrant delete sonucu status=completed
    except Exception as e:
        log.warning(f"[Indexer] Vektor silme hatasi (document_id={document_id}): {e}")
        return 0


def index_document(
    document_id: str,
    chunks: List[str],
    embedder,
    qdrant_client,
    collection_name: str,
    batch_size: int = 32,
) -> int:
    """
    Chunk listesini Mursit ile vektorlestirip company_corpus'a yazar.
    Her chunk icin komsu baglam penceresi (context_chars=100) eklenir.
    Dondurulen deger: indexlenen chunk sayisi.
    """
    if not chunks:
        log.warning(f"[Indexer] document_id='{document_id}': chunk listesi bos, indexleme atlandi.")
        return 0

    # Collection yoksa olustur
    ensure_company_collection(qdrant_client, collection_name, vector_size=embedder.vector_size)

    total_indexed = 0
    for batch_start in range(0, len(chunks), batch_size):
        batch = chunks[batch_start: batch_start + batch_size]

        points = []
        for i, chunk_text in enumerate(batch):
            chunk_idx = batch_start + i
            # Komsu baglam: embedding'e giren metin genisletilir, SQLite'taki metin degismez
            prev_text = chunks[chunk_idx - 1] if chunk_idx > 0 else None
            next_text = chunks[chunk_idx + 1] if chunk_idx < len(chunks) - 1 else None
            emb_input = build_embedding_input(chunk_text, prev_text, next_text, context_chars=100)

            point_id = _doc_point_id(document_id, chunk_idx)
            points.append((point_id, chunk_idx, chunk_text, emb_input))

        # Batch encode
        emb_texts = [f"passage: {p[3]}" for p in points]
        vectors = embedder.encode(emb_texts)

        qdrant_points = []
        for (point_id, chunk_idx, chunk_text, _emb_input), vector in zip(points, vectors):
            qdrant_points.append(
                qmodels.PointStruct(
                    id=point_id,
                    vector=vector,
                    payload={
                        "document_id": document_id,
                        "chunk_idx": chunk_idx,
                        "text": chunk_text,
                        "source": "company_document",
                    },
                )
            )

        qdrant_client.upsert(collection_name=collection_name, points=qdrant_points)
        total_indexed += len(qdrant_points)
        log.info(f"[Indexer] Batch {batch_start//batch_size + 1}: {len(qdrant_points)} nokta yazildi.")

    log.info(f"[Indexer] document_id='{document_id}': toplam {total_indexed} chunk indexlendi.")
    return total_indexed


def index_single_chunk(
    document_id: str,
    chunk_idx: int,
    chunk_text: str,
    embedder,
    qdrant_client,
    collection_name: str,
    point_id: str = None,
    prev_chunk_text: Optional[str] = None,
    next_chunk_text: Optional[str] = None,
    context_chars: int = 100,
) -> str:
    """
    Tek bir chunk'i embed edip Qdrant'a upsert eder.
    prev_chunk_text / next_chunk_text verilirse baglam penceresi kullanilir.
    point_id: Qdrant UUID string. None ise uuid.uuid4() ile uretilir.
    Upsert edilen point_id stringi dondurur.
    """
    import uuid as _uuid
    pid = point_id or str(_uuid.uuid4())
    pid_uuid = _uuid.UUID(pid) if isinstance(pid, str) else pid

    emb_input = build_embedding_input(chunk_text, prev_chunk_text, next_chunk_text, context_chars)
    log.debug(
        f"[Indexer] single chunk emb_input len={len(emb_input)}, "
        f"chunk_text len={len(chunk_text)}, "
        f"prev={'yes' if prev_chunk_text else 'no'}, next={'yes' if next_chunk_text else 'no'}"
    )
    vector = embedder.encode([f"passage: {emb_input}"])[0]
    qdrant_client.upsert(
        collection_name=collection_name,
        points=[
            qmodels.PointStruct(
                id=str(pid_uuid),
                vector=vector,
                payload={
                    "document_id": document_id,
                    "chunk_idx": chunk_idx,
                    "text": chunk_text,
                    "source": "company_document",
                },
            )
        ],
    )
    log.info(
        f"[Indexer] Single chunk upsert: document_id={document_id}, "
        f"chunk_idx={chunk_idx}, point_id={str(pid_uuid)}, chars={len(chunk_text)}, "
        f"emb_input_chars={len(emb_input)}"
    )
    return str(pid_uuid)


def delete_point(point_id: str, qdrant_client, collection_name: str) -> None:
    """Tek bir Qdrant point'i point_id ile siler."""
    import uuid as _uuid
    pid_uuid = _uuid.UUID(point_id)
    try:
        qdrant_client.delete(
            collection_name=collection_name,
            points_selector=qmodels.PointIdsList(points=[str(pid_uuid)]),
        )
        log.info(f"[Indexer] Point silindi: {str(pid_uuid)}")
    except Exception as e:
        log.warning(f"[Indexer] Point silinemedi ({str(pid_uuid)}): {e}")


def process_chunk_and_index(
    doc_id: str,
    document_id: str,
    qdrant_client,
    embedder,
    collection_name: str,
) -> int:
    """
    Preprocessed metin uzerinden Chunklama -> Full Text Senkronizasyonu ->
    SQLite Chunk Kaydı -> Qdrant Embedding & Indexing pipeline'ını çalıştırır.
    """
    from src.pipeline.documents import doc_store
    from src.pipeline.documents.parser import chunk_generic

    try:
        log.info(f"[DocumentIndexer] Chunklama & Indeksleme basladi: doc_id={doc_id}")
        preprocessed_text = doc_store.get_preprocessed_text(doc_id)
        if not preprocessed_text or not preprocessed_text.strip():
            raise ValueError("Preprocessed metin bos veya bulunamadi.")

        # 1. Chunk -- preprocessed metin uzerinden
        chunk_tuples = chunk_generic(preprocessed_text)
        if not chunk_tuples:
            raise ValueError("0 chunk uretildi. Metinden chunk olusturulamadi.")

        chunk_texts = [t for t, _s, _e in chunk_tuples]
        chunk_offsets = [(s, e) for _t, s, e in chunk_tuples]

        # 2. KRITIK: full_text = preprocessed_text olmali!
        doc_store.save_full_text(doc_id, preprocessed_text)

        # 3. Chunk metinlerini + ofsetleri SQLite'a yaz
        doc_store.save_chunks(doc_id, chunk_texts, chunk_offsets)

        # 4. Embed & Index (Qdrant)
        chunk_count = index_document(
            document_id, chunk_texts, embedder, qdrant_client, collection_name
        )

        # 5. Kaydi guncelle
        doc_store.update_document(doc_id, status="indexed", chunk_count=chunk_count, error=None)
        log.info(
            f"[DocumentIndexer] Chunklama & Indexleme tamamlandi: "
            f"doc_id={doc_id}, chunk_count={chunk_count}"
        )
        return chunk_count

    except Exception as e:
        log.error(f"[DocumentIndexer] Chunklama/Indexleme hatasi: doc_id={doc_id}, hata={e}")
        doc_store.update_document(doc_id, status="failed", error=str(e)[:500])
        raise

