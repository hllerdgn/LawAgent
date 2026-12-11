"""
src/admin/shared/pdf_text_utils.py — Ortak PDF Metin Temizleme Yardimcilari
===========================================================================
Bu modul hem legal pipeline (cleaner.py) hem de sirket belgesi preprocessing
(preprocessor.py) tarafindan import edilir.

Fonksiyonlar:
  merge_wrapped_lines(text)       — Satir sarmasi (PDF wrap) ve satır sonu tirelerini birlestirir
  dedup_consecutive_lines(text)   — Art arda gelen ayni satirlari temizler
  normalize_whitespace(text)      — Fazla bosluk / tab / newline normalize eder
  strip_page_numbers(text)        — Tek başına duran sayfa numarası satırlarını siler
  extract_footnotes(text)         — '* ... (ç.n.)' dipnot bloklarını metinden ayıklar
"""

import re

__all__ = [
    "merge_wrapped_lines",
    "dedup_consecutive_lines",
    "normalize_whitespace",
    "strip_page_numbers",
    "extract_footnotes",
    "_dehyphenate",
]

_PAGE_NUMBER_LINE = re.compile(r"^\s*\d{1,4}\s*(?:\r?\n|$)", re.MULTILINE)


def strip_page_numbers(text: str) -> str:
    """Tek başına bir satırı dolduran, sadece rakamlardan oluşan satırları siler."""
    return _PAGE_NUMBER_LINE.sub("", text)


_FOOTNOTE_BLOCK = re.compile(
    r"(?:^|\n)"          # satır başı
    r"(?:"
        r"\*+\s*\n"      # ** veya * — ardından yeni satır
        r"|"
        r"\(\*+\)\s*\n"  # (*) veya (**) — ardından yeni satır
        r"|"
        r"\*+\s+"        # * veya ** — ardından boşluk (satır içi başlangıç)
    r")"
    r".*?"               # dipnot gövdesi
    r"\(ç\.n\.\)"        # (ç.n.) ile biter
    r"\s*(?=\n|$)",      # satır sonu veya belge sonu
    re.DOTALL
)


def extract_footnotes(text: str) -> tuple[str, list[str]]:
    """
    '*' veya '**' ile başlayıp '(ç.n.)' ile biten blokları ana metinden çıkarır.
    Döner: (dipnotsuz_metin, [dipnot1, dipnot2, ...])
    """
    footnotes = []

    def _capture(m):
        footnotes.append(m.group(0).strip())
        return "\n"

    clean_text = _FOOTNOTE_BLOCK.sub(_capture, text)
    return clean_text, footnotes



_DEHYPHEN_PATTERN = re.compile(r"([a-zçğıöşü])-\s*\n\s*([a-zçğıöşü])")


def _dehyphenate(text: str) -> str:
    """
    Satır sonunda tire ile bölünmüş kelimeleri birleştirir.
    'oynaya-\nmama' -> 'oynayamama'
    'oynaya- \nmama' -> 'oynayamama'  (tire sonrası boşluk da olabilir)

    DİKKAT: Bu, gerçek bileşik kelime tirelerini (örn. 'Türk-İslam',
    'gel-git') de yanlışlıkla birleştirebilir EĞER satır sonuna denk
    gelirlerse. Pratik çözüm: satır sonu tiresi + küçük harfle devam
    eden İKİ TARAFI DA küçük harfli kelime parçası ise birleştir,
    biri büyük harfle başlıyorsa (özel isim/bileşik olabilir) birleştirme.
    """
    def _replace(m):
        return m.group(1) + m.group(2)

    return _DEHYPHEN_PATTERN.sub(_replace, text)


def normalize_whitespace(text: str) -> str:
    """Fazla boşluk, tab ve yeni satırları normalize eder."""
    text = re.sub(r"[ \t]+", " ", text)     # yatay boşluklar → tek boşluk
    text = re.sub(r"\n{3,}", "\n\n", text)  # 3+ newline → 2 newline
    return text.strip()


def merge_wrapped_lines(text: str) -> str:
    """
    Satır birleştirme kuralı (PDF çıktısı için):

    1. Önce satır sonu tireleri birleştirilir (_dehyphenate).
    2. Bir satır cümle sonu noktalamasıyla BİTMİYORSA ([^.!?:;]$)
       VE bir sonraki satır küçük harfle (^[a-zçğıöşü]) başlıyorsa
       iki satırı boşlukla birleştirir.

    Boş satırlar (paragraf ayraçları) korunur.
    """
    text = _dehyphenate(text)
    lines = [line.strip() for line in text.split("\n")]
    merged: list[str] = []

    for line in lines:
        if not line:
            if merged and merged[-1] != "":
                merged.append("")
            continue

        if not merged or merged[-1] == "":
            merged.append(line)
            continue

        prev = merged[-1]
        # prev cümle sonuyla bitmiyorsa VE curr küçük harfle başlıyorsa birleştir
        if re.search(r"[^.!?:;]$", prev) and re.match(r"^[a-zçğıöşü]", line):
            merged[-1] = f"{prev} {line}"
        else:
            merged.append(line)

    return "\n".join(merged).strip()


def dedup_consecutive_lines(text: str) -> tuple[str, int]:
    """
    Art arda gelen birebir aynı satırları temizler.

    Döndürür: (temiz_metin, kaldirilan_satir_sayisi)
    """
    lines = text.split("\n")
    deduped: list[str] = []
    removed_count = 0

    for line in lines:
        s = line.strip()
        if not s:
            deduped.append(line)
            continue
        if deduped and deduped[-1].strip() == s:
            removed_count += 1
            continue
        deduped.append(line)

    return "\n".join(deduped).strip(), removed_count
