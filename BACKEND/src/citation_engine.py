"""
citation_engine.py — LawAgent AI Deterministik Atıf & Kaynak Eşleme Motoru
=============================================================================
Bu modül:
  1. Retrieved chunk'ları [K1], [K2] formatında yapılandırılmış XML bağlamına çevirir.
  2. LLM çıktısındaki atıfları ([K1], [K2]) deterministik olarak doğrular.
  3. Yalnızca metinde fiilen kullanılan veya doğrudan dayanak olan kaynakları
     API 'sources' listesine ekler (kaynak uydurma ve mükerrerliği önler).
"""

import os
import re
from typing import Dict, List, Tuple, Any, Optional
try:
    from src.legal_normalizer import CANONICAL_LAW_NAMES
except ImportError:
    from legal_normalizer import CANONICAL_LAW_NAMES


def get_canonical_law_title(law_code: str) -> str:
    """Kısa kanun kodundan (TKHK) resmi tam başlığı üretir."""
    code_clean = (law_code or "").strip().upper()
    return CANONICAL_LAW_NAMES.get(code_clean, law_code or "Mevzuat")


def clean_source_excerpt(
    text: str,
    max_len: Optional[int] = None,
    article_no: Optional[str] = None,
) -> str:
    """Kaynak metninden '[Bağlam: ...]' ön ekini ve sondaki yarım/sonraki madde overlap kuyruğunu temizler."""
    if not text:
        return ""
    cleaned = re.sub(
        r"^\s*\[Bağlam:[^\]]*\]\s*[-–—:]?\s*",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"^\s*[-–—]+\s*", "", cleaned).strip()

    # Kendi madde numarası dışındaki bir sonraki açık MADDE başlığından sonrasını kes
    if article_no:
        art_clean = str(article_no).strip()
        next_art_match = re.search(
            rf"\s+(?:MADDE|Madde)\s+(?!{re.escape(art_clean)}\b)\d+\s*[-–—:]",
            cleaned,
        )
        if next_art_match and next_art_match.start() > 40:
            cleaned = cleaned[: next_art_match.start()].strip()

    # Sondaki bir sonraki maddeye ait başlık/alt-başlık overlap zincirini temizle
    # Ör: "... bağlılıktan kurtulur. 2. Süresiz öneri a. Hazır olanlar arasında"
    # veya "... hükümler saklıdır. II. Öneri ve kabul 1. Süreli öneri"
    cleaned = re.sub(
        r"(?:\s+(?:[IVXLCDM]+\.|[A-Za-zÇĞİÖŞÜçğıöşü]\.|\d+\.)\s+[^\n.!?]{1,80})+$",
        "",
        cleaned,
    ).strip()

    # Sonda nokta/ünlem/soru işaretiyle bitmeyen kalan yarım cümle/kelime varsa son noktada kes
    if cleaned and cleaned[-1] not in ".!?\"”')":
        last_dot = cleaned.rfind(".")
        if last_dot > 40 and len(cleaned) - last_dot <= 140:
            cleaned = cleaned[: last_dot + 1].strip()

    if max_len is None or len(cleaned) <= max_len:
        return cleaned

    sliced = cleaned[:max_len]
    last_dot = sliced.rfind(".")
    if last_dot >= int(max_len * 0.55):
        return sliced[: last_dot + 1].strip()
    last_space = sliced.rfind(" ")
    if last_space > 40:
        return sliced[:last_space].rstrip(" ,;:-") + "…"
    return sliced.strip() + "…"


def _merge_article_chunks(primary_chunk: Dict, all_chunks: Optional[List[Dict]]) -> str:
    """Aynı kanun ve maddeye ait birden fazla chunk varsa overlap'i temizleyerek tam metni birleştirir."""
    primary_text = clean_source_excerpt(primary_chunk.get("text", ""))
    if not all_chunks or str(primary_chunk.get("source", "")).lower() == "company_document":
        return primary_text

    law = str(primary_chunk.get("law") or "").strip().upper()
    art_no = str(primary_chunk.get("article_no") or "").strip()
    if not law or not art_no:
        return primary_text

    same_art_texts: List[str] = []
    seen_texts = set()
    for c in [primary_chunk, *all_chunks]:
        if str(c.get("law") or "").strip().upper() == law and str(c.get("article_no") or "").strip() == art_no:
            t = clean_source_excerpt(c.get("text", ""))
            if t and t not in seen_texts:
                seen_texts.add(t)
                same_art_texts.append(t)

    if len(same_art_texts) <= 1:
        return primary_text

    merged = same_art_texts[0]
    for nxt in same_art_texts[1:]:
        if nxt in merged:
            continue
        # Overlap kontrolü: merged'in sonu ile nxt'nin başı çakışıyor mu?
        overlap_len = 0
        max_check = min(len(merged), len(nxt), 200)
        for k in range(max_check, 15, -1):
            if merged.endswith(nxt[:k]):
                overlap_len = k
                break
        if overlap_len > 0:
            merged = merged + nxt[overlap_len:]
        else:
            merged = merged + "\n\n" + nxt
    return merged


def build_grounded_context(chunks: List[Dict], source_filter: Optional[str] = None) -> Tuple[str, Dict[str, Dict]]:
    """
    Retrieved chunk listesini yapılandırılmış XML formatına dönüştürür ve
    her kaynağa benzersiz bir etiket ([K1], [K2]...) atar.
    
    Returns:
        context_str: Prompt'a enjekte edilecek metin.
        source_map: {"K1": chunk_dict, "K2": chunk_dict, ...}
    """
    lines = ["<HUKUKI_KAYNAKLAR>"]
    source_map: Dict[str, Dict] = {}
    
    k_index = 1
    for c in chunks:
        source_type = str(c.get("source", "Mevzuat")).upper()
        if source_filter and source_type != source_filter.upper():
            continue
            
        key = f"K{k_index}"
        source_map[key] = c
        
        if source_type == "COMPANY_DOCUMENT":
            doc_name = c.get("filename", "Bilinmeyen Belge")
            page_info = f" (Sayfa {c.get('page')})" if c.get("page") else ""
            lines.append(
                f"[KAYNAK {key}]\n"
                f"Tür: Şirket/Büro Belgesi\n"
                f"Belge: {doc_name}{page_info}\n"
                f"Metin: {c.get('text', '').strip()}"
            )
        elif source_type == "YARGITAY":
            decision_id = c.get("decision_id", "Emsal Karar")
            lines.append(
                f"[KAYNAK {key}]\n"
                f"Tür: Yargıtay Emsal Kararı\n"
                f"Karar Künyesi: {decision_id}\n"
                f"Hukuki İlke: {c.get('text', '').strip()}"
            )
        else:
            law_raw = c.get("law", "Mevzuat")
            law_full = get_canonical_law_title(law_raw)
            art_no = str(c.get("article_no", "")).strip()
            clean_body = clean_source_excerpt(c.get("text", ""), article_no=art_no or None)
            lines.append(
                f"[KAYNAK {key}]\n"
                f"Tür: Kanun Maddesi\n"
                f"Kanun: {law_full} ({law_raw})\n"
                f"Madde: {art_no if art_no else 'Genel Hüküm'}\n"
                f"Metin: {clean_body}"
            )
            
        lines.append("")  # Boşluk
        k_index += 1
        
    lines.append("</HUKUKI_KAYNAKLAR>")
    return "\n".join(lines), source_map


def validate_and_extract_citations(
    answer: str,
    source_map: Dict[str, Dict],
    fallback_chunks: Optional[List[Dict]] = None,
) -> Tuple[str, List[Dict], bool]:
    """
    Yanıttaki [K1], [K2] gibi etiketleri tarar, source_map ile doğrular
    ve sadece atıf alan gerçek kaynakları listeler.
    
    Returns:
        sanitized_answer: Doğrulanmış yanıt metni.
        validated_sources: API'ye döndürülecek kaynak listesi.
        is_fully_grounded: Tüm atıflar doğru mu?
    """
    if not answer:
        return "", [], False
        
    # Yanıtta geçen tüm [K\d+] etiketlerini bul
    found_tags = set(re.findall(r"\[(K\d+)\]", answer))
    
    validated_sources: List[Dict] = []
    seen_source_keys = set()
    invalid_tags = set()
    
    for tag in sorted(found_tags, key=lambda x: int(x[1:])):
        if tag in source_map:
            chunk = source_map[tag]
            law_name = chunk.get("law") or chunk.get("filename") or "Mevzuat"
            art_no = str(chunk.get("article_no", "")).strip()
            
            # Mükerrerlik engelleme
            source_key = f"{law_name}_{art_no}"
            if source_key not in seen_source_keys:
                seen_source_keys.add(source_key)
                validated_sources.append({
                    "kanun": get_canonical_law_title(law_name) if str(chunk.get("source", "")).lower() != "company_document" else law_name,
                    "madde": art_no,
                    "ozet": _merge_article_chunks(chunk, fallback_chunks),
                    "citation_key": tag,
                })
        else:
            invalid_tags.add(tag)
            
    # Geçersiz / uydurma etiketleri metinden temizle
    sanitized_answer = answer
    for inv_tag in invalid_tags:
        sanitized_answer = re.sub(rf"\[{inv_tag}\]", "", sanitized_answer)
        
    # Eğer model [K_i] etiketi kullanmadıysa ama madde numarası eşleşiyorsa fallback
    if not validated_sources and fallback_chunks:
        mentioned_articles = set(re.findall(r"m(?:adde)?\.?\s*(\d+)", sanitized_answer, re.IGNORECASE))
        for c in fallback_chunks:
            c_art = str(c.get("article_no", "")).strip()
            if c_art and c_art in mentioned_articles:
                law_name = c.get("law") or c.get("filename") or "Mevzuat"
                source_key = f"{law_name}_{c_art}"
                if source_key not in seen_source_keys:
                    seen_source_keys.add(source_key)
                    validated_sources.append({
                        "kanun": get_canonical_law_title(law_name) if str(c.get("source", "")).lower() != "company_document" else law_name,
                        "madde": c_art,
                        "ozet": _merge_article_chunks(c, fallback_chunks),
                        "citation_key": "auto_matched",
                    })
                    
    # Eğer hala kaynak listesi boşsa ve metin olumlu bir analiz ise, skorlu chunk'ları koy
    # v2.3: Skor eşiği — skoru düşük chunk'lar fallback olarak da eklenmez
    MIN_FALLBACK_SCORE = float(os.environ.get("MIN_FALLBACK_SCORE", "0.25"))
    if not validated_sources and fallback_chunks and len(fallback_chunks) > 0:
        for c in fallback_chunks[:3]:
            # Hibrit skor veya cross_score eşiği kontrolü
            _chunk_score = c.get("skor", c.get("cross_score", 1.0))
            if _chunk_score < MIN_FALLBACK_SCORE:
                continue
            law_name = c.get("law") or c.get("filename") or "Mevzuat"
            art_no = str(c.get("article_no", "")).strip()
            source_key_fb = f"{law_name}_{art_no}"
            if source_key_fb not in seen_source_keys:
                seen_source_keys.add(source_key_fb)
                validated_sources.append({
                    "kanun": get_canonical_law_title(law_name) if str(c.get("source", "")).lower() != "company_document" else law_name,
                    "madde": art_no,
                    "ozet": _merge_article_chunks(c, fallback_chunks),
                    "citation_key": "top_retrieved",
                })
            
    is_fully_grounded = len(invalid_tags) == 0
    return sanitized_answer.strip(), validated_sources, is_fully_grounded
