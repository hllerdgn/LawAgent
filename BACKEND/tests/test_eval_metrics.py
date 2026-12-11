from src.eval.metrics import hit_at_k, mean_reciprocal_rank, score_ranked_results


def test_hit_at_1_and_mrr():
    ranked = [
        {"law": "6102", "article_no": "18"},
        {"law": "6098", "article_no": "347"},
    ]
    scored = score_ranked_results(ranked, "6098", "347", k=1)
    assert scored["hit_at_k"] == 0.0
    assert scored["rank"] == 2
    assert scored["rr"] == 0.5
    assert hit_at_k(1, 1) == 1.0
    assert mean_reciprocal_rank([1, 2, None]) == (1.0 + 0.5 + 0.0) / 3
