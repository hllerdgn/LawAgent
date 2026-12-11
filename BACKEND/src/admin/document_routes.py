"""
src/admin/document_routes.py - Sirket Belgesi Yukleme & Yonetim Endpointleri
=============================================================================
Endpointler:
  POST   /admin/documents                     - Belge yukle (PDF/DOCX/TXT, max 10MB)
  GET    /admin/documents                     - Belge listesi
  GET    /admin/documents/{id}                - Tek belge detayi
  GET    /admin/documents/{id}/chunks         - Belge chunk'lari (sayfalanmis)
  DELETE /admin/documents/{id}               - Belge + vektorleri sil
  POST   /admin/documents/{id}/preprocess     - Belgeyi preprocess et
  POST   /admin/documents/{id}/chunk          - Preprocessed belgeyi chunk'la ve indexle
  PATCH  /admin/documents/{id}/chunks/boundary- Chunk sinirini kaydir
  POST   /admin/documents/{id}/chunks/rechunk - Hedef sayiya gore yeniden bol
"""

import os
import re
import logging
from pathlib import Path
from typing import Optional
from math import ceil

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Query
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from src.admin.auth import verify_admin_session
from src.scope_checker import clear_route_cache
from src.pipeline.documents import (
    doc_store,
    process_parse_and_preprocess,
    process_chunk_and_index,
    preprocess_document,
    execute_boundary_shift,
    execute_rechunk,
    delete_document_vectors,
)
from src.config.settings import DATA_DIR

log = logging.getLogger("LawAgent.DocumentRoutes")

router = APIRouter(dependencies=[Depends(verify_admin_session)])

# Yuklemeler icin dizin
_UPLOAD_DIR = DATA_DIR / "company_docs"
_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Kabul edilen MIME tipleri ve uzantilari
_ALLOWED_MIME = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "text/plain": "txt",
}
_ALLOWED_EXT = {"pdf", "docx", "txt"}
_MAX_BYTES = 10 * 1024 * 1024  # 10 MB


def _slugify(text: str) -> str:
    """Dosya adini URL-safe slug'a cevir."""
    text = re.sub(r"[^\w\s-]", "", text.lower())
    text = re.sub(r"[\s_-]+", "_", text).strip("_")
    return text[:64] or "document"


def _get_qdrant_and_embedder():
    """Retriever singleton'indan qdrant ve embedder al."""
    from src.generator import get_retriever
    retriever = get_retriever()
    return retriever.qdrant, retriever.embedder


def _get_company_collection() -> str:
    from src.config.settings import settings
    return settings.COMPANY_COLLECTION_NAME


# ── Background Tasks ──────────────────────────────────────────────────────────

async def _parse_and_preprocess(doc_id: str, file_path: str, file_type: str, document_id: str) -> None:
    """Parse -> Preprocess (arka planda calisir, status='preprocessed' ile sonlanir)."""
    try:
        await run_in_threadpool(process_parse_and_preprocess, doc_id, file_path, file_type)
    except Exception as e:
        log.error(f"[DocumentRoutes] Preprocessing hatasi: doc_id={doc_id}, hata={e}")


async def _chunk_and_index(doc_id: str, document_id: str) -> None:
    """Preprocessed metin uzerinden Chunk -> Embed -> Index pipeline (arka planda calisir)."""
    try:
        collection_name = _get_company_collection()
        qdrant, embedder = await run_in_threadpool(_get_qdrant_and_embedder)
        await run_in_threadpool(
            process_chunk_and_index, doc_id, document_id, qdrant, embedder, collection_name
        )
        clear_route_cache()
    except Exception as e:
        log.error(f"[DocumentRoutes] Chunklama/Indexleme hatasi: doc_id={doc_id}, hata={e}")


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/documents", summary="Sirket belgesi yukle", tags=["Documents"])
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    _: str = Depends(verify_admin_session),
):
    """
    PDF, DOCX veya TXT belge yukle.
    - Max 10 MB
    - Ayni belge (dosya adi slug) zaten varsa OVERWRITE edilir.
    """
    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    content_type = (file.content_type or "").split(";")[0].strip()
    if ext not in _ALLOWED_EXT and content_type not in _ALLOWED_MIME:
        raise HTTPException(
            status_code=422,
            detail=f"Desteklenmeyen format. Kabul edilen: PDF, DOCX, TXT. Gelen: .{ext} / {content_type}",
        )
    if ext not in _ALLOWED_EXT:
        raise HTTPException(
            status_code=422,
            detail=f"Desteklenmeyen uzanti: .{ext}. Kabul edilen: .pdf, .docx, .txt",
        )

    contents = await file.read()
    if len(contents) > _MAX_BYTES:
        raise HTTPException(
            status_code=422,
            detail=f"Dosya boyutu siniri asildi ({len(contents)/1024/1024:.1f} MB). Max 10 MB.",
        )

    filename = file.filename or f"document.{ext}"
    document_id = _slugify(Path(filename).stem)
    collection_name = _get_company_collection()

    existing = doc_store.get_document_by_document_id(document_id)
    if existing:
        log.info(f"[DocumentRoutes] Overwrite: document_id='{document_id}', eski kayit siliniyor.")
        try:
            qdrant, _ = _get_qdrant_and_embedder()
            delete_document_vectors(document_id, qdrant, collection_name)
        except Exception as e:
            log.warning(f"[DocumentRoutes] Eski vektorler silinemedi: {e}")
        if existing.file_path:
            try:
                Path(existing.file_path).unlink(missing_ok=True)
            except Exception:
                pass
        doc_store.delete_document(existing.id)

    save_path = _UPLOAD_DIR / f"{document_id}.{ext}"
    save_path.write_bytes(contents)

    record = doc_store.create_document(
        filename=filename,
        file_type=ext,
        document_id=document_id,
        file_path=str(save_path),
    )

    background_tasks.add_task(_parse_and_preprocess, record.id, str(save_path), ext, document_id)

    return {
        "id": record.id,
        "document_id": document_id,
        "filename": filename,
        "file_type": ext,
        "status": "uploading",
        "message": f"'{filename}' yuklendi, preprocessing arka planda baslatildi.",
    }


@router.get("/documents", summary="Belge listesi", tags=["Documents"])
async def list_documents(_: str = Depends(verify_admin_session)):
    """Yuklenmis tum sirket belgelerini listeler."""
    records = doc_store.list_documents()
    return {
        "documents": [
            {
                "id": r.id,
                "filename": r.filename,
                "file_type": r.file_type,
                "status": r.status,
                "chunk_count": r.chunk_count,
                "document_id": r.document_id,
                "created_at": r.created_at,
                "updated_at": r.updated_at,
                "error": r.error,
            }
            for r in records
        ],
        "total": len(records),
    }


@router.get("/documents/{doc_id}", summary="Belge detayi", tags=["Documents"])
async def get_document(doc_id: str, _: str = Depends(verify_admin_session)):
    """Tek belge detayini dondurur."""
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")
    return {
        "id": record.id,
        "filename": record.filename,
        "file_type": record.file_type,
        "status": record.status,
        "chunk_count": record.chunk_count,
        "document_id": record.document_id,
        "file_path": record.file_path,
        "dropped_line_count": record.dropped_line_count,
        "raw_text": doc_store.get_raw_text(record.id) or doc_store.get_full_text(record.id),
        "preprocessed_text": doc_store.get_preprocessed_text(record.id),
        "footnotes": doc_store.get_footnotes(record.id),
        "created_at": record.created_at,
        "updated_at": record.updated_at,
        "error": record.error,
    }


@router.delete("/documents/{doc_id}", summary="Belge sil", tags=["Documents"])
async def delete_document(doc_id: str, _: str = Depends(verify_admin_session)):
    """
    Belgeyi ve company_corpus'taki vektorlerini siler.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    collection_name = _get_company_collection()

    try:
        qdrant, _ = _get_qdrant_and_embedder()
        delete_document_vectors(record.document_id, qdrant, collection_name)
    except Exception as e:
        log.warning(f"[DocumentRoutes] Vektor silme hatasi (doc_id={doc_id}): {e}")

    doc_store.delete_chunks(doc_id)

    if record.file_path:
        try:
            Path(record.file_path).unlink(missing_ok=True)
        except Exception as e:
            log.warning(f"[DocumentRoutes] Dosya silinemedi ({record.file_path}): {e}")

    doc_store.delete_document(doc_id)
    clear_route_cache()

    return {"status": "ok", "message": f"'{record.filename}' ve ilgili vektorler silindi."}


# ── Preprocess Endpoint ───────────────────────────────────────────────────────

@router.post("/documents/{doc_id}/preprocess", summary="Belgeyi preprocess et", tags=["Documents"])
async def preprocess_document_route(
    doc_id: str,
    force: bool = Query(default=False, description="Mevcut chunk'lari ve manuel duzenlemeleri sil"),
    _: str = Depends(verify_admin_session),
):
    """
    Daha once yuklenmis belgenin ham metnini preprocessing pipeline'indan gecirir.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    raw_text = doc_store.get_raw_text(doc_id) or doc_store.get_full_text(doc_id)
    if not raw_text:
        raise HTTPException(
            status_code=409,
            detail=(
                f"'{record.filename}' belgesi icin ham metin bulunamadi. "
                "Bu islem icin belgeyi silin ve yeniden yukleyin."
            ),
        )

    existing_chunks = doc_store.get_all_chunks(doc_id)
    if existing_chunks:
        manually_edited_count = sum(1 for c in existing_chunks if c.manually_edited)
        if manually_edited_count > 0 and not force:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"{manually_edited_count} chunk elle düzenlenmiş. "
                    "Yeniden preprocess etmek mevcut tüm chunk'ları ve düzenlemeleri silecektir. "
                    "Devam etmek için force=true gönderin."
                ),
            )
        collection_name = _get_company_collection()
        try:
            qdrant, _ = _get_qdrant_and_embedder()
            delete_document_vectors(record.document_id, qdrant, collection_name)
        except Exception as e:
            log.warning(f"[DocumentRoutes] Preprocess oncesi Qdrant silme hatasi: {e}")
        doc_store.delete_chunks(doc_id)
        doc_store.update_document(doc_id, chunk_count=0)

    doc_store.update_document(doc_id, status="preprocessing")
    try:
        prep_result = await run_in_threadpool(preprocess_document, raw_text)
    except Exception as e:
        doc_store.update_document(doc_id, status="failed", error=str(e)[:500])
        raise HTTPException(status_code=500, detail=f"Preprocessing hatasi: {e}")

    preprocessed_text = prep_result["preprocessed_text"]
    dropped_line_count = prep_result["dropped_line_count"]
    merged_line_count = prep_result.get("merged_line_count", 0)
    footnotes = prep_result.get("footnotes", [])

    await run_in_threadpool(
        doc_store.save_preprocessed_text, doc_id, preprocessed_text, dropped_line_count, footnotes
    )
    doc_store.update_document(
        doc_id,
        status="preprocessed",
        dropped_line_count=dropped_line_count,
        chunk_count=0,
        error=None,
    )

    log.info(
        f"[DocumentRoutes] Preprocess tamamlandi: doc_id={doc_id}, "
        f"dropped={dropped_line_count}, merged={merged_line_count}, footnotes={len(footnotes)}"
    )

    return {
        "status": "ok",
        "doc_id": doc_id,
        "filename": record.filename,
        "dropped_line_count": dropped_line_count,
        "merged_line_count": merged_line_count,
        "footnotes_count": len(footnotes),
        "preprocessed_chars": len(preprocessed_text),
        "raw_chars": len(raw_text),
    }


# ── Chunk & Index Endpoint ───────────────────────────────────────────────────

@router.post("/documents/{doc_id}/chunk", summary="Belgeyi chunk'la ve indexle", tags=["Documents"])
async def chunk_document_route(
    doc_id: str,
    background_tasks: BackgroundTasks,
    _: str = Depends(verify_admin_session),
):
    """
    Preprocessed durumdaki belgeyi anlamsal cumle sinirlarinda chunk'lara boler
    ve Qdrant company_corpus koleksiyonuna indexler.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    if record.status != "preprocessed":
        raise HTTPException(
            status_code=409,
            detail=f"Chunklama icin belgenin durumu 'preprocessed' olmalidir (su anki durum: '{record.status}').",
        )

    preprocessed_text = doc_store.get_preprocessed_text(doc_id)
    if not preprocessed_text or not preprocessed_text.strip():
        raise HTTPException(
            status_code=409,
            detail="Preprocessed metin bulunamadi veya bos. Lutfen once belgeyi preprocess edin.",
        )

    doc_store.update_document(doc_id, status="chunking", error=None)
    background_tasks.add_task(_chunk_and_index, doc_id, record.document_id)

    return {
        "status": "ok",
        "doc_id": doc_id,
        "message": f"'{record.filename}' belgesi icin chunking ve indeksleme baslatildi.",
    }


@router.get("/documents/{doc_id}/chunks", summary="Belge chunk listesi", tags=["Documents"])
async def get_document_chunks(
    doc_id: str,
    limit: int = Query(default=50, ge=1, le=200, description="Sayfa basi chunk sayisi"),
    offset: int = Query(default=0, ge=0, description="Atlanacak chunk sayisi"),
    _: str = Depends(verify_admin_session),
):
    """
    Belgeye ait chunk'lari chunk_index siralamasiyla dondurur.
    SQLite'ta kayit yoksa (eski belgeler) Qdrant'tan lazy migration yapar.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    # SQLite'tan cek
    _, sqlite_total = doc_store.get_chunks(doc_id, limit=1, offset=0)

    # Lazy Migration: SQLite bos ama belge indexed ise Qdrant'tan cek
    if sqlite_total == 0 and record.status == "indexed" and record.chunk_count > 0:
        log.info(
            f"[Chunks] doc_id={doc_id} — SQLite'ta chunk yok, "
            f"Qdrant'tan lazy migration baslatiyor (chunk_count={record.chunk_count})"
        )
        try:
            collection_name = _get_company_collection()
            qdrant, _ = await run_in_threadpool(_get_qdrant_and_embedder)
            from qdrant_client.http import models as qm
            all_points = []
            next_offset = None
            while True:
                result, next_offset = qdrant.scroll(
                    collection_name=collection_name,
                    scroll_filter=qm.Filter(
                        must=[qm.FieldCondition(
                            key="document_id",
                            match=qm.MatchValue(value=record.document_id),
                        )]
                    ),
                    limit=200,
                    offset=next_offset,
                    with_payload=True,
                    with_vectors=False,
                )
                all_points.extend(result)
                if next_offset is None:
                    break

            if all_points:
                all_points.sort(key=lambda p: p.payload.get("chunk_idx", 0))
                chunk_texts = [p.payload.get("text", "") for p in all_points]

                # Ofsetleri yeniden hesapla: chunk metinlerini sırayla birleşik full_text'e
                # karakter bazında map et. full_text mevcut değilse offsets=None ile kaydet.
                full_text = doc_store.get_full_text(doc_id)
                if full_text:
                    offsets: list[tuple[int, int]] = []
                    cursor = 0
                    for ct in chunk_texts:
                        idx = full_text.find(ct, cursor)
                        if idx == -1:
                            # Tam eşleşme yoksa (kırpılmış vb.) ham ofseti koru
                            offsets.append((cursor, cursor + len(ct)))
                        else:
                            offsets.append((idx, idx + len(ct)))
                            cursor = idx + len(ct)
                    await run_in_threadpool(doc_store.save_chunks, doc_id, chunk_texts, offsets)
                    log.info(
                        f"[Chunks] Lazy migration tamamlandi (ofsetli): doc_id={doc_id}, "
                        f"{len(chunk_texts)} chunk SQLite'a yazildi"
                    )
                else:
                    # full_text yoksa ofset olmadan kaydet (rechunk/shift hata verir ama crash önlenir)
                    await run_in_threadpool(doc_store.save_chunks, doc_id, chunk_texts)
                    log.warning(
                        f"[Chunks] Lazy migration: doc_id={doc_id} — full_text yok, "
                        "ofset olmadan kaydedildi (rechunk/shift devre dışı)"
                    )
            else:
                log.warning(
                    f"[Chunks] doc_id={doc_id} — Qdrant'ta da chunk bulunamadi "
                    f"(collection={collection_name}, document_id={record.document_id})"
                )
        except Exception as e:
            log.warning(f"[Chunks] Lazy migration hatasi doc_id={doc_id}: {e}")

    chunks, total = doc_store.get_chunks(doc_id, limit=limit, offset=offset)
    return {
        "doc_id": doc_id,
        "filename": record.filename,
        "total": total,
        "limit": limit,
        "offset": offset,
        "pages": ceil(total / limit) if limit > 0 else 1,
        "has_offsets": any(c.start_char is not None for c in chunks),
        "chunks": [
            {
                "chunk_index": c.chunk_index,
                "chunk_text": c.chunk_text,
                "char_count": c.char_count,
                "start_char": c.start_char,
                "end_char": c.end_char,
                "manually_edited": c.manually_edited,
            }
            for c in chunks
        ],
    }


# ── Boundary Shift ────────────────────────────────────────────────────────────

class BoundaryShiftRequest(BaseModel):
    boundary_index: int
    new_offset: int


@router.patch("/documents/{doc_id}/chunks/boundary", summary="Chunk sinirini kaydir", tags=["Documents"])
async def shift_chunk_boundary(
    doc_id: str,
    body: BoundaryShiftRequest,
    _: str = Depends(verify_admin_session),
):
    """
    Chunk[boundary_index] ile Chunk[boundary_index+1] arasindaki siniri yeni
    bir karakter ofseti ile kaydirip her iki chunk'i Qdrant'ta yeniden embed eder.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    try:
        collection_name = _get_company_collection()
        qdrant, embedder = await run_in_threadpool(_get_qdrant_and_embedder)
        updated_n, updated_n1 = await run_in_threadpool(
            execute_boundary_shift,
            doc_id,
            record.document_id,
            body.boundary_index,
            body.new_offset,
            qdrant,
            embedder,
            collection_name,
        )
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[DocumentRoutes] Boundary shift hatasi: {e}")
        raise HTTPException(
            status_code=500,
            detail="Boundary shift islemi sirasinda hata olustu: " + str(e),
        )

    return {
        "status": "ok",
        "boundary_index": body.boundary_index,
        "new_offset": body.new_offset,
        "chunks": [
            {
                "chunk_index": updated_n.chunk_index,
                "chunk_text": updated_n.chunk_text,
                "char_count": updated_n.char_count,
                "start_char": updated_n.start_char,
                "end_char": updated_n.end_char,
                "manually_edited": updated_n.manually_edited,
            },
            {
                "chunk_index": updated_n1.chunk_index,
                "chunk_text": updated_n1.chunk_text,
                "char_count": updated_n1.char_count,
                "start_char": updated_n1.start_char,
                "end_char": updated_n1.end_char,
                "manually_edited": updated_n1.manually_edited,
            },
        ],
    }


# ── Rechunk to Count ──────────────────────────────────────────────────────────

@router.post(
    "/documents/{doc_id}/chunks/rechunk",
    summary="Belgeyi hedef chunk sayisina gore yeniden bol",
    tags=["Documents"],
)
async def rechunk_document(
    doc_id: str,
    target_count: int = Query(..., ge=1, le=500, description="Hedef chunk sayisi"),
    force: bool = Query(default=False, description="Manuel duzenlemeleri zorla sil"),
    _: str = Depends(verify_admin_session),
):
    """
    Belgenin tüm chunk'larini siler ve full_text'i cumle sinirlarinda
    yaklasik esit `target_count` parcaya yeniden boler.
    """
    record = doc_store.get_document(doc_id)
    if not record:
        raise HTTPException(status_code=404, detail=f"Belge bulunamadi: {doc_id}")

    try:
        collection_name = _get_company_collection()
        qdrant, embedder = await run_in_threadpool(_get_qdrant_and_embedder)
        new_chunks = await run_in_threadpool(
            execute_rechunk,
            doc_id,
            record.document_id,
            target_count,
            force,
            qdrant,
            embedder,
            collection_name,
        )
        clear_route_cache()
    except HTTPException:
        raise
    except Exception as e:
        log.error(f"[DocumentRoutes] Rechunk hatasi: {e}")
        raise HTTPException(
            status_code=500,
            detail="Rechunk islemi sirasinda hata olustu: " + str(e),
        )

    return {
        "status": "ok",
        "doc_id": doc_id,
        "target_count": target_count,
        "actual_count": len(new_chunks),
        "chunks": [
            {
                "chunk_index": c.chunk_index,
                "chunk_text": c.chunk_text,
                "char_count": c.char_count,
                "start_char": c.start_char,
                "end_char": c.end_char,
                "manually_edited": c.manually_edited,
            }
            for c in new_chunks
        ],
    }
