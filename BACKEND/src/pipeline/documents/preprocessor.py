"""
src/admin/preprocessor.py — Şirket Belgesi Preprocessing Modülü
================================================================
preprocess_document(raw_text) -> dict

Şirket belgelerine özgü: PDF satır sarması + satır sonu tireleri + tekrar satırlar düzeltilir,
whitespace normalize edilir.

Pipeline:
  1. Satır sarması ve tire birleştirilir (merge_wrapped_lines)
  2. Art arda tekrar satırlar temizlenir (dedup_consecutive_lines)
  3. Whitespace normalize edilir (normalize_whitespace)
  4. İstatistik: kaç satır otomatik düzeltildi

Dönüş:
  {
      "preprocessed_text": str,
      "dropped_line_count": int,   -- dedup ile silinen satır sayısı
      "merged_line_count": int,    -- PDF wrap birleştirme tahmini
  }
"""

import logging
import re
from typing import Union, Dict, Any

from src.pipeline.shared.pdf_text_utils import (
    extract_footnotes,
    strip_page_numbers,
    dedup_consecutive_lines,
    _dehyphenate,
    merge_wrapped_lines,
    normalize_whitespace,
)

log = logging.getLogger("LawAgent.DocumentPreprocessor")


def preprocess_document(raw_data: Union[Dict[str, Any], str]) -> dict:
    """
    Ham belge verisini temizleyip normalize eder.
    
    Akış sırası (KRİTİK):
      1. extract_footnotes      — dipnotları ÖNCE çıkar ('* ... (ç.n.)')
      2. strip_page_numbers     — sonra sayfa numaralarını sil (tek başına rakam satırları)
      3. dedup_consecutive_lines— art arda tekrar eden satırları temizle
      4. _dehyphenate           — satır sonu tirelerini birleştir
      5. merge_wrapped_lines    — satır sarmasını cümle bazında birleştir
      6. normalize_whitespace   — boşlukları normalize et
    """
    if isinstance(raw_data, str):
        data = {"raw_text": raw_data}
    else:
        data = dict(raw_data)

    text = data.get("raw_text", "")
    if not text or not text.strip():
        return {
            **data,
            "preprocessed_text": "",
            "footnotes": [],
            "dropped_line_count": 0,
            "merged_line_count": 0,
        }

    original_line_count = text.count("\n")

    # 1. Dipnotları ÖNCE çıkar
    text, footnotes = extract_footnotes(text)

    # 2. Sonra sayfa numaralarını sil
    text = strip_page_numbers(text)

    # 3. Art arda gelen aynı satırları temizle
    text, dup_count = dedup_consecutive_lines(text)

    # 4. Satır sonu tireleri birleştir
    text = _dehyphenate(text)

    # 5. Satır sarmasını birleştir
    text_before_wrap = text
    text = merge_wrapped_lines(text)
    merged_line_count = max(0, text_before_wrap.count("\n") - text.count("\n"))

    # 6. Whitespace normalize
    text = normalize_whitespace(text)

    log.info(
        f"[DocumentPreprocessor] "
        f"original_lines={original_line_count}, "
        f"footnotes={len(footnotes)}, "
        f"merged_wrap={merged_line_count}, "
        f"dedup_removed={dup_count}, "
        f"final_chars={len(text)}"
    )

    return {
        **data,
        "preprocessed_text": text,
        "footnotes": footnotes,
        "dropped_line_count": dup_count,
        "merged_line_count": merged_line_count,
    }


def process_parse_and_preprocess(doc_id: str, file_path: str, file_type: str) -> dict:
    """
    Belge dosyasini parse eder, ham metni kaydeder, preprocessing'ten gecirir
    ve sonucu SQLite'a status='preprocessed' olarak kaydeder.

    NOT: full_text bu aşamada YAZILMAZ — preprocessed_text üzerinden chunklama
    yapan process_chunk_and_index tarafından yazılır. Bu sayede full_text her
    zaman chunklamanın kaynak aldığı metinle tutarlı kalır.
    """
    from src.pipeline.documents import doc_store
    from src.pipeline.documents.parser import parse_document

    try:
        log.info(f"[DocumentPreprocessor] Yukleme sonrasi isleme basladi: doc_id={doc_id}, file={file_path}")
        doc_store.update_document(doc_id, status="preprocessing")
        text = parse_document(file_path, file_type)
        if not text.strip():
            raise ValueError("Belgeden metin cikarilamadi.")

        doc_store.save_raw_text(doc_id, text)
        # full_text burada kasıtlı olarak YAZILMIYOR.
        # process_chunk_and_index preprocessed_text'i full_text olarak kaydedecek,
        # böylece rechunker her zaman doğru metne erişir.

        prep_result = preprocess_document({"raw_text": text})
        preprocessed_text = prep_result["preprocessed_text"]
        dropped_line_count = prep_result["dropped_line_count"]
        footnotes = prep_result.get("footnotes", [])

        doc_store.save_preprocessed_text(
            doc_id, preprocessed_text, dropped_line_count, footnotes=footnotes
        )
        doc_store.update_document(
            doc_id,
            status="preprocessed",
            dropped_line_count=dropped_line_count,
            error=None,
        )
        log.info(f"[DocumentPreprocessor] Preprocessing tamamlandi (status=preprocessed): doc_id={doc_id}")
        return prep_result
    except Exception as e:
        log.error(f"[DocumentPreprocessor] Preprocessing hatasi: doc_id={doc_id}, hata={e}")
        doc_store.update_document(doc_id, status="failed", error=str(e)[:500])
        raise

