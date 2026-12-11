"""
src/pipeline/legal_documents — Mevzuat (Resmi Gazete / mevzuat.gov.tr) Pipeline
================================================================================
scraper      : mevzuat.gov.tr PDF scraper
preprocessor : Ham JSON temizleyici ve madde ayıklayıcı
storage      : raw_corpus ve clean_corpus versiyonlu dosya depolama
"""

from src.pipeline.legal_documents import storage
from src.pipeline.legal_documents.scraper import scrape_law, build_pdf_url
from src.pipeline.legal_documents.preprocessor import clean_raw

__all__ = ["storage", "scrape_law", "build_pdf_url", "clean_raw"]
