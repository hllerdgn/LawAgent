import re
import sys
from pathlib import Path

# Set up BACKEND root
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from src.pipeline.documents import doc_store
from src.pipeline.documents.preprocessor import preprocess_document
from src.pipeline.shared.pdf_text_utils import (
    strip_page_numbers,
    extract_footnotes,
    _dehyphenate,
    merge_wrapped_lines,
)
from src.pipeline.legal_documents.preprocessor import clean_raw


def test_roman_preprocessing():
    conn = doc_store._get_conn()
    doc_store._migrate_schema(conn)

    # Find Harper Lee document or create hermetic mock document
    row = conn.execute(
        "SELECT id, filename, raw_text FROM documents WHERE filename LIKE '%Harper%' OR filename LIKE '%Bulbul%'"
    ).fetchone()
    is_mock = False
    if not row:
        is_mock = True
        mock_raw = (
            "Karakterler bahçede sakin bir şekilde oturuyordu.\n"
            "10\n"
            "Güneş yavaşça batıyordu.\n"
            "*\n"
            "Bu bir çevirmen dipnotudur (ç.n.)\n"
            "Ertesi gün erkenden kalktılar ve yola koyuldular.\n"
            "11\n"
            "Yol boyunca sessizlik hâkimdi.\n"
        )
        rec = doc_store.create_document(
            filename="Harper-Lee-Mock.pdf",
            file_type="pdf",
            document_id="harper-lee-mock-doc",
        )
        doc_store.save_raw_text(rec.id, mock_raw)
        row = conn.execute("SELECT id, filename, raw_text FROM documents WHERE id = ?", (rec.id,)).fetchone()

    assert row is not None, "Veritabaninda belge bulunamadi!"
    doc_id = row["id"]
    filename = row["filename"]
    raw_text = row["raw_text"] or doc_store.get_raw_text(doc_id)
    assert raw_text, "raw_text bulunamadi!"

    # Check for lone numbers in raw_text
    page_num_re = re.compile(r"^\s*\d{1,4}\s*$", re.MULTILINE)
    raw_lone_nums = page_num_re.findall(raw_text)
    assert len(raw_lone_nums) > 0, "Raw text içinde yalnız sayfa numarası bulunmalıydı!"

    # Run preprocessing
    res = preprocess_document({"raw_text": raw_text})
    prep_text = res["preprocessed_text"]
    footnotes = res["footnotes"]

    # 1. Sayfa numaraları kaybolmalı
    prep_lone_nums = page_num_re.findall(prep_text)
    assert len(prep_lone_nums) == 0, f"Yalnız sayfa numaraları silinmeliydi: {prep_lone_nums[:5]}"

    # 2. Dipnot blokları ana metinden çıkmış olmalı
    assert len(footnotes) > 0, "En az bir dipnot çıkarılmalıydı!"
    for fn in footnotes:
        assert "(ç.n.)" in fn, f"Dipnot '(ç.n.)' içermeli: {fn}"
        assert fn not in prep_text, "Dipnot ana metinde kalmış!"

    # 3. Cümle akışı testi (sayfa numarası ve tire bölünmesi)
    sample_raw = "kırmasaydılar\n11\ndaha"
    sample_res = preprocess_document({"raw_text": sample_raw})
    assert "kırmasaydılar daha" in sample_res["preprocessed_text"]

    sample_hyphen = "oynaya-\n12\nmama"
    sample_hyphen_res = preprocess_document({"raw_text": sample_hyphen})
    assert "oynayamama" in sample_hyphen_res["preprocessed_text"]

    # 4. Save to db and re-read test
    doc_store.save_preprocessed_text(doc_id, prep_text, res["dropped_line_count"], footnotes=footnotes)
    read_fn = doc_store.get_footnotes(doc_id)
    assert len(read_fn) == len(footnotes)

    if is_mock:
        doc_store.delete_document(doc_id)


def test_legal_cleaner_regression():
    raw_law = {
        "law_id": "4721",
        "law_name": "TÜRK MEDENÎ KANUNU",
        "scraped_at": "2026-09-30T12:00:00Z",
        "articles": [
            {
                "no": "1",
                "baslik": "A. Hukukun uygulanması ve kaynakları",
                "metin": "Kanun, sözüyle ve özüyle değindiği bütün konularda uygulanır.\nKanunda uygulanabilir bir hüküm yoksa, hâkim, örf ve âdet hukukuna göre karar verir.",
            },
            {
                "no": "97",
                "baslik": "C. Ayırt etme gücünün bulunmaması",
                "metin": "Vesayet altındaki kişinin fiil ehliyeti kısıtlanmıştır.\nKanunda gösterilen ayrık durumlar saklıdır.",
            },
        ],
    }
    cleaned_law = clean_raw(raw_law)
    articles = cleaned_law["articles"]
    assert len(articles) == 2
    assert articles[0]["no"] == "1"
    assert articles[1]["no"] == "97"
    assert "Vesayet altındaki" in articles[1]["metin"]


if __name__ == "__main__":
    test_roman_preprocessing()
    test_legal_cleaner_regression()
    print("TÜM TESTLER BAŞARIYLA GEÇTİ!")
