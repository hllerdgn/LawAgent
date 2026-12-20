"""
src/pipeline/scraping/law_scraper.py — mevzuat.gov.tr PDF Scraper
==================================================================
PDF tabanlı yaklaşım — HTML scraping yerine tercih edildi:
  • JS render riski yok (PDF statik)
  • Selector kırılganlığı yok
  • robots.txt'te Disallow yok — sadece Noindex (arama motoru direktifi)
  • PyMuPDF zaten requirements.txt'te mevcut

URL formatı: /MevzuatMetin/{tertip}.{tur}.{no}.pdf
  tertip=1 (Cumhuriyet), tur=5 (Kanun), no=<KanunNo>
  Örn: TMK/4721 → /MevzuatMetin/1.5.4721.pdf

Senkron fonksiyon — BackgroundTask içinde run_in_threadpool ile çağrılır.
Dosyaya yazmaz, sadece ham dict döndürür (storage.py yazar).

Retry: tenacity ile 5 deneme, exponential backoff (2s → 30s).
"""

import io
import re
from datetime import datetime, timezone
from typing import Optional

import fitz  # PyMuPDF
import requests
from tenacity import (
    before_sleep_log,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from core.logging import log

# ── Sabitler ──────────────────────────────────────────────────────────────────

_REQUEST_TIMEOUT = 60  # PDF büyük olabilir
_MEVZUAT_BASE = "https://www.mevzuat.gov.tr"
_PDF_PATH_TEMPLATE = "/MevzuatMetin/{tertip}.{tur}.{no}.pdf"

# Resmi URL formatı: {Tür}.{Tertip}.{No}.pdf
#   Tür    = Mevzuat türü  (1=Kanun, 2=KHK, 3=Nizamname, 4=Tüzük, 7=Yönetmelik...)
#   Tertip  = Yayın serisi (5=5.Tertip, 4=4.Tertip ...)
#   No      = Kanun numarası
# Örn: TBK/6098 → 1.5.6098.pdf,  TMK/4721 → 1.5.4721.pdf
_PDF_PATH_TEMPLATE = "/MevzuatMetin/{tur}.{tertip}.{no}.pdf"
_DEFAULT_TUR    = "1"   # Kanun
_DEFAULT_TERTIP = "5"   # 5. Tertip (Cumhuriyet dönemi)

_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/pdf,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
}

# Madde satırı kalıbı: "MADDE 1-", "Geçici Madde 2-", "Ek Madde 1-" vb.
_ARTICLE_PATTERN = re.compile(
    r"^(?:(GEÇİCİ|Geçici|EK|Ek)\s+)?(MADDE|Madde)\s+(\d+)\s*[:\-–—]",
    re.MULTILINE,
)
_TRAILING_TABLE_PATTERN = re.compile(
    r"\n\s*(?:\d{4}\s+SAYILI\s+KANUNA\s+(?:EK\s+VE\s+DEĞİŞİKLİK\s+GETİREN\s+MEVZUAT|İŞLENEMEYEN\s+HÜKÜM)|YÜRÜRLÜĞE\s+GİRİŞ\s+TARİHLERİNİ\s+GÖSTERİR\s+TABLO)",
    re.IGNORECASE,
)


import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

@retry(
    stop=stop_after_attempt(5),
    wait=wait_exponential(multiplier=1, min=2, max=30),
    retry=retry_if_exception_type(requests.RequestException),
    before_sleep=before_sleep_log(log, 20),  # logging.INFO
    reraise=True,
)
def _fetch_pdf_bytes(url: str) -> bytes:
    """PDF'yi indirir. RequestException → retry tetiklenir."""
    log.info(f"[Scraper] PDF indiriliyor: {url}")
    response = requests.get(url, headers=_HEADERS, timeout=_REQUEST_TIMEOUT, verify=False)
    response.raise_for_status()
    return response.content


# ── PDF Parse ─────────────────────────────────────────────────────────────────

def _parse_pdf(pdf_bytes: bytes) -> tuple[str, list[dict]]:
    """
    PDF byte'larını parse ederek (law_name, articles) çifti döndürür.

    Ham parse — hiçbir temizlik yapılmaz:
    Dipnotlar, KHK şerhleri, değişiklik notları madde metnine dahil saklanır.
    Temizlik cleaner.py'nin sorumluluundadır (preprocess adımı).

    Madde ayrıştırma stratejisi:
    1. Her sayfanın metnini birleştir
    2. "MADDE N-" kalıbıyla metni böl
    3. Her parçayı ham madde olarak kaydet

    Returns:
        (law_name, articles)
        articles: [{"no": str, "baslik": str, "metin": str}]  ← ham, temizlenmemiş
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")

    # Kanun adı: önce metadata, sonra ilk sayfa ilk satır
    law_name = doc.metadata.get("title", "").strip()

    # Tüm sayfaları birleştir (blocks modu: justify ve duplicate glyph riskini azaltır)
    full_text = "\n".join(
        b[4] for page in doc for b in page.get_text("blocks") if b[4]
    )
    doc.close()

    if not law_name:
        for line in full_text.splitlines():
            line = line.strip()
            if len(line) > 10 and not line.startswith("MADDE"):
                law_name = line
                break

    # Kanun sonundaki yürürlük/değişiklik tablosunu ana metinden ayır (son maddeye karışmasın)
    table_match = _TRAILING_TABLE_PATTERN.search(full_text)
    if table_match:
        full_text = full_text[: table_match.start()].strip()

    # Maddeleri kaba olarak böl
    articles = []
    splits = _ARTICLE_PATTERN.split(full_text)
    # splits: [ön_metin, prefix_opt, keyword, "1", metin1, prefix_opt, keyword, "2", metin2, ...]
    i = 1
    while i + 3 <= len(splits):
        prefix = (splits[i] or "").strip().lower()
        raw_no = splits[i + 2].strip()
        if prefix.startswith("geçici") or prefix.startswith("gecici"):
            madde_no = f"Gecici-{raw_no}"
        elif prefix == "ek":
            madde_no = f"Ek-{raw_no}"
        else:
            madde_no = raw_no
        # Ham metin — dipnotlar olduğu gibi kalır
        metin_raw = (splits[i + 3] if i + 3 < len(splits) else "").strip()

        # İlk satır başlık parse önce yapılır, temizlik değil
        lines = metin_raw.splitlines()
        if lines and not re.match(r"^(?:(?:GEÇİCİ|Geçici|EK|Ek)\s+)?(?:MADDE|Madde)", lines[0]):
            baslik = lines[0].strip()
            metin = "\n".join(lines[1:]).strip()
        else:
            baslik = ""
            metin = metin_raw

        articles.append({"no": madde_no, "baslik": baslik, "metin": metin})
        i += 4

    log.info(f"[Scraper] {len(articles)} madde parse edildi (ham, dipnotlar dahil).")
    return law_name, articles


# ── URL Yardımcıları ──────────────────────────────────────────────────────────

def build_pdf_url(
    law_no: str,
    tur: str = _DEFAULT_TUR,
    tertip: str = _DEFAULT_TERTIP,
) -> str:
    """
    Kanun numarasından PDF URL'i oluşturur.

    Args:
        law_no: Kanun numarası ("4721", "6098" vb.)
        tur:    Mevzuat türü  (1=Kanun, 2=KHK, 7=Yönetmelik ...)
        tertip: Yayın serisi  (5=5.Tertip, 4=4.Tertip ...)

    Örn:
        build_pdf_url("4721")         → .../1.5.4721.pdf  (TMK)
        build_pdf_url("6098")         → .../1.5.6098.pdf  (TBK)
        build_pdf_url("572", tur="7") → .../7.5.572.pdf   (Yönetmelik)
    """
    path = _PDF_PATH_TEMPLATE.format(tur=tur, tertip=tertip, no=law_no)
    return f"{_MEVZUAT_BASE}{path}"


# ── Ana Fonksiyon ─────────────────────────────────────────────────────────────

def scrape_law(
    law_id: str,
    url: str,
    law_name: Optional[str] = None,
) -> dict:
    """
    mevzuat.gov.tr'den kanun maddelerini PDF üzerinden çeker.

    Args:
        law_id:   Kanun kimliği (örn. "4721")
        url:      PDF URL'i — mevzuat.gov.tr/MevzuatMetin/... formatında olmalı
        law_name: Kanun adı (opsiyonel; PDF metadata'dan çıkarılmaya çalışılır)

    Returns:
        {
            "law_id": str,
            "law_name": str,
            "url": str,
            "scraped_at": str (ISO 8601),
            "articles": [{"no": str, "baslik": str, "metin": str}]
        }

    Raises:
        requests.RequestException: 5 retry sonrası bağlantı hatası
        fitz.FitzError: PDF bozuk veya parse edilemiyor
    """
    pdf_bytes = _fetch_pdf_bytes(url)
    parsed_name, articles = _parse_pdf(pdf_bytes)

    return {
        "law_id": law_id,
        "law_name": law_name or parsed_name or law_id,
        "url": url,
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "articles": articles,
    }
