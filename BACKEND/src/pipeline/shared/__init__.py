from src.pipeline.shared.pdf_text_utils import (
    merge_wrapped_lines,
    dedup_consecutive_lines,
    normalize_whitespace,
    strip_page_numbers,
    extract_footnotes,
    _dehyphenate,
)

__all__ = [
    "merge_wrapped_lines",
    "dedup_consecutive_lines",
    "normalize_whitespace",
    "strip_page_numbers",
    "extract_footnotes",
    "_dehyphenate",
]
