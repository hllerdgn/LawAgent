"""Retrieval sıralama metrikleri."""

from __future__ import annotations

from typing import Iterable, Sequence


def _normalize(value: object) -> str:
    return str(value or "").strip().lower()


def _is_hit(chunk: dict, expected_law: str, expected_article: str) -> bool:
    law = _normalize(chunk.get("law"))
    art = _normalize(chunk.get("article_no"))
    return law == _normalize(expected_law) and art == _normalize(expected_article)


def first_relevant_rank(
    ranked: Sequence[dict],
    expected_law: str,
    expected_article: str,
) -> int | None:
    for i, chunk in enumerate(ranked, start=1):
        if _is_hit(chunk, expected_law, expected_article):
            return i
    return None


def hit_at_k(rank: int | None, k: int = 1) -> float:
    if rank is None:
        return 0.0
    return 1.0 if rank <= k else 0.0


def mean_reciprocal_rank(ranks: Iterable[int | None]) -> float:
    ranks = list(ranks)
    if not ranks:
        return 0.0
    return sum((1.0 / r) if r else 0.0 for r in ranks) / len(ranks)


def score_ranked_results(
    ranked: Sequence[dict],
    expected_law: str,
    expected_article: str,
    k: int = 1,
) -> dict:
    rank = first_relevant_rank(ranked, expected_law, expected_article)
    return {
        "rank": rank,
        "hit_at_k": hit_at_k(rank, k),
        "rr": (1.0 / rank) if rank else 0.0,
    }
