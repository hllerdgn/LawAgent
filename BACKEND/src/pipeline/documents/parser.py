"""
src/admin/parser.py — Şirket Belgesi Parser & Anlamsal Chunker
================================================================
parse_document(file_path, file_type) -> str
chunk_generic(text, max_tokens, overlap_tokens) -> List[Tuple[str, int, int]]
build_embedding_input(chunk_text, prev_text, next_text, context_chars) -> str

Chunking Stratejisi (v3 — Anlamsallık):
  1. Paragraf ayraç: \\n\\n
  2. Cümleler: noktalama + Büyük Harf / \\n\\n sınırı kuralı
     Kısaltma istisna listesi (AV., SN., VB., TL., MD., VD., DR., PROF., NO., M., NO):
     bunlar cümle sonu SAYILMAZ
  3. Cümleleri max_tokens sınırında ardışık grupla — bir cümle asla ikiye bölünmez
  4. start_char / end_char doğrudan cümle sınırından türetilir

build_embedding_input:
  Qdrant'a yazılan embedding bu genişletilmiş metinden üretilir, ancak
  SQLite'taki chunk_text HALA orijinal, temiz, örtüşmeyen sınırlarla kalır.
"""

import re
import logging
from pathlib import Path
from typing import Literal, List, Tuple, Optional

log = logging.getLogger("LawAgent.DocumentParser")

FileType = Literal["pdf", "docx", "txt"]

# Mürşit-Base-TR BERT tabanlıdır (max_seq_length = 512).
# Türkçede eklemeli yapı sebebiyle 1 kelime ~ 1.5 - 2 token üretir.
# Context penceresi (100+100 char) ile birlikte 512 token sınırını aşmamak için:
# Hedef: ~200-220 kelime (yaklaşık 300-350 token).
_WORDS_PER_TOKEN = 1.35
_TARGET_TOKENS   = 300
_TARGET_WORDS    = int(_TARGET_TOKENS / _WORDS_PER_TOKEN)  # ~222 kelime

# ── Kısaltma istisnaları ───────────────────────────────────────────────────────
# Noktadan hemen önceki son token'ın kısaltma olup olmadığını kontrol eden kalıp.
# Sona sabitlenmiştir (\.$), böylece önceki kelimelerdeki kısaltmalar ("Av. Ali geldi.")
# sonraki gerçek cümle sonunu ("geldi.") maskelemez.
_ABBREV_END_PATTERN = re.compile(
    r"""
    \b
    (?:
        Av|Sn|Bn|Bay|Bayan|
        vb|vs|vd|
        Dr|Prof|Doç|Doc|Yrd|
        md|Md|m|M|
        no|No|nr|Nr|
        TL|USD|EUR|
        lt|kg|km|cm|mm|
        Ort|Art|Para|Fık|Fik|
        mad|bend|bkz
    )
    \.$
    """,
    re.VERBOSE | re.IGNORECASE,
)

# Cumle sonu olarak sayilan niteleme:
# Noktalama (. ! ?) + ardindan bosluk/satir sonu + Buyuk Harf veya rakam
_SENTENCE_END_PATTERN = re.compile(
    r'(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ0-9\u201c\u2018"])'
)


# ── Dosya Parserlari ───────────────────────────────────────────────────────────

def parse_document(file_path, file_type: str) -> str:
    path = Path(file_path)
    file_type = file_type.lower().strip(".")
    if file_type == "pdf":
        return _parse_pdf(path)
    elif file_type == "docx":
        return _parse_docx(path)
    elif file_type == "txt":
        return _parse_txt(path)
    else:
        raise ValueError(f"Desteklenmeyen dosya formati: {file_type}")


def _parse_pdf(path: Path) -> str:
    try:
        import pymupdf as fitz
    except ImportError:
        import fitz
    doc = fitz.open(str(path))
    pages = []
    for page in doc:
        blocks = page.get_text("blocks")
        text_blocks = [b[4].strip() for b in blocks if b[6] == 0 and b[4].strip()]
        pages.append("\n".join(text_blocks))
    doc.close()
    return "\n\n".join(pages)


def _parse_docx(path: Path) -> str:
    from docx import Document
    doc = Document(str(path))
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    return "\n\n".join(paragraphs)


def _parse_txt(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return path.read_text(encoding="latin-1")


# ── Cumle Bolme ───────────────────────────────────────────────────────────────

def split_into_sentences(text: str) -> List[Tuple[str, int, int]]:
    """
    Metni cumlelerine ayirir.

    Kural:
    - Paragraf sinirlari (\\n\\n+) dogal cumle/blok siniridir
    - Paragraf icinde: Noktalama (. ! ?) + bosluk/satir sonu + Buyuk Harf = cumle siniri
    - Kisaltma istisnalari (_ABBREV_END_PATTERN) devreye girdiginde nokta cumle sonu sayilmaz

    Donus: List[Tuple[str, int, int]] — [(cumle_text, start_char, end_char), ...]

    NOT: str.find() yerine regex tabanlı paragraf ofset takibi kullanılır;
    tekrarlı paragraf/cümle metinlerinde kayma olmaz.
    """
    text = text or ""
    if not text.strip():
        return []

    sentences: List[Tuple[str, int, int]] = []

    # Paragraf sınırlarını MUTLAK ofsetlerle bul (re.split yerine re.finditer)
    para_sep = re.compile(r'\n\n+')
    para_ranges: List[Tuple[int, int]] = []
    prev_end = 0
    for m in para_sep.finditer(text):
        para_ranges.append((prev_end, m.start()))
        prev_end = m.end()
    para_ranges.append((prev_end, len(text)))

    for p_start, p_end in para_ranges:
        para = text[p_start:p_end]
        if not para.strip():
            continue

        # Potansiyel cumle sonu pozisyonlarini bul (para-ici relatif)
        split_positions: List[int] = []
        for m in _SENTENCE_END_PATTERN.finditer(para):
            pos_in_para = m.start()
            # Noktadan hemen onceki kelime kisaltma ise cumle sonu sayma
            if _ABBREV_END_PATTERN.search(para[:pos_in_para].rstrip()):
                continue
            split_positions.append(pos_in_para + 1)

        prev_in_para = 0
        for sp in split_positions:
            seg_raw = para[prev_in_para:sp]
            seg = seg_raw.strip()
            if seg:
                leading = len(seg_raw) - len(seg_raw.lstrip())
                local_start = prev_in_para + leading
                sentences.append((seg, p_start + local_start, p_start + local_start + len(seg)))
            prev_in_para = sp

        seg_raw = para[prev_in_para:]
        remaining = seg_raw.strip()
        if remaining:
            leading = len(seg_raw) - len(seg_raw.lstrip())
            local_start = prev_in_para + leading
            sentences.append((remaining, p_start + local_start, p_start + local_start + len(remaining)))

    return sentences



# ── Anlamsal Chunker ──────────────────────────────────────────────────────────

def chunk_generic(
    text: str,
    max_tokens: int = _TARGET_TOKENS,
    overlap_tokens: int = 0,  # Chunk siniri cumle sinirindan turetilir; overlap=0 (bkz. build_embedding_input)
) -> List[Tuple[str, int, int]]:
    """
    Metni anlamsall-duyarli sekilde chunk'lara boler.

    Algoritma:
    1. Metni split_into_sentences ile cumlelerine ayir (paragraf ve noktalama duyarli)
    2. Cumleler max_tokens sinirini asana kadar biriktir
    3. Bir cumle max_tokens'tan uzunsa: o cumleyi TEK BASINA chunk yap, bolme
    4. start_char / end_char cumle sinirindan turetilir (ortusme YOK)

    Donus: List[Tuple[str, int, int]]  — (chunk_text, start_char, end_char)
    """
    max_words = int(max_tokens / _WORDS_PER_TOKEN)
    text = text or ""

    if not text.strip():
        return []

    all_sentences = split_into_sentences(text)
    if not all_sentences:
        return [(text.strip(), 0, len(text))]

    # 2. Cumlelerden chunk'lari olustur
    result: List[Tuple[str, int, int]] = []
    current_sents: List[Tuple[str, int, int]] = []
    current_words = 0
    MIN_MEANINGFUL_WORDS = 5

    def _flush():
        nonlocal current_sents, current_words
        if not current_sents:
            return
        chunk_start = current_sents[0][1]
        chunk_end   = current_sents[-1][2]
        chunk_text  = text[chunk_start:chunk_end]

        # 5 kelimeden kisa chunk'lar: Onceki chunk varsa ona birlestir (veri kaybi ve anlamsiz mini-chunk'lari onle)
        if len(chunk_text.split()) < MIN_MEANINGFUL_WORDS and result:
            prev_text, prev_start, _prev_end = result[-1]
            result[-1] = (text[prev_start:chunk_end], prev_start, chunk_end)
        elif chunk_text.strip():
            result.append((chunk_text, chunk_start, chunk_end))
        else:
            log.warning(f"[DocumentParser] Boş chunk atlandı: start={chunk_start}, end={chunk_end}")

        current_sents = []
        current_words = 0

    for sent_text, s, e in all_sentences:
        sent_words = len(sent_text.split())

        # Tek basina max_words'tan uzun cumle: oncekini flush et, sonra bunu tek chunk yap
        if sent_words >= max_words:
            _flush()
            result.append((sent_text, s, e))
            continue

        # Mevcut cumleyi eklemek max_words'i asiyorsa: once flush, sonra yeni chunk'a ekle
        if current_words + sent_words > max_words and current_sents:
            _flush()

        current_sents.append((sent_text, s, e))
        current_words += sent_words

    _flush()

    log.info(f"[DocumentParser] {len(all_sentences)} cumle -> {len(result)} chunk")
    return result


# ── Baglam Pencereli Embedding Girdisi ────────────────────────────────────────

def build_embedding_input(
    chunk_text: str,
    prev_text: Optional[str] = None,
    next_text: Optional[str] = None,
    context_chars: int = 100,
) -> str:
    """
    Qdrant'a yazilacak embedding icin chunk_text'e komsu chunk baglamini ekler.

    - Qdrant'a yazilan VEKTOR bu genisletilmis metinden uretilir
    - SQLite'taki chunk_text (ve UI'da gosterilen) degismez
    - context_chars: her komsudan alinacak max karakter sayisi

    Donus: embedding modeline gonderilecek zenginlestirilmis metin
    """
    prefix = prev_text[-context_chars:] if prev_text else ""
    suffix = next_text[:context_chars]  if next_text else ""

    parts = []
    if prefix:
        parts.append(prefix)
    parts.append(chunk_text)
    if suffix:
        parts.append(suffix)

    return " ".join(parts).strip()
