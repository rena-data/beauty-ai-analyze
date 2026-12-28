"""CTR-based Bayesian-smoothed product re-ranker for Beauty AI Analyze."""

from __future__ import annotations

from collections import Counter
from typing import Any

DEFAULT_PRIOR_WEIGHT = 5.0
DEFAULT_PRIOR_RATE = 0.05
DEFAULT_TRENDING_MIN_CLICKS = 2
DEFAULT_MAX_TRENDING_PER_CATEGORY = 2


def _normalize_token(value: Any) -> str:
    return " ".join(str(value or "").strip().lower().split())


def make_product_key(brand: Any, name: Any) -> str:
    """Build a normalized lookup key for a product."""
    return f"{_normalize_token(brand)}::{_normalize_token(name)}"


def aggregate_click_counts(
    click_rows: list[dict[str, Any]] | None,
    *,
    season_type: str | None = None,
) -> dict[str, int]:
    """Aggregate raw click event rows into a normalized ``brand::name -> count`` map."""
    if not click_rows:
        return {}

    target_season = _normalize_token(season_type) if season_type else ""
    counts: Counter[str] = Counter()
    for row in click_rows:
        if not isinstance(row, dict):
            continue
        if target_season:
            row_season = _normalize_token(row.get("season_type"))
            if row_season and row_season != target_season:
                continue
        brand = row.get("product_brand") or row.get("brand") or ""
        name = row.get("product_name") or row.get("name") or ""
        if not _normalize_token(name):
            continue
        counts[make_product_key(brand, name)] += 1
    return dict(counts)


def _normalize_click_map(
    click_counts: dict[Any, int] | list[dict[str, Any]] | None,
    season_type: str = "",
) -> tuple[dict[str, int], dict[str, int]]:
    """Normalize flexible click count inputs into (by_brand_and_name, by_name_only) dicts."""
    if not click_counts:
        return {}, {}

    if isinstance(click_counts, list):
        return aggregate_click_counts(click_counts, season_type=season_type), {}

    by_pair: dict[str, int] = {}
    by_name: dict[str, int] = {}
    for raw_key, raw_val in click_counts.items():
        try:
            count = max(0, int(raw_val or 0))
        except (TypeError, ValueError):
            continue
        if isinstance(raw_key, tuple) and len(raw_key) >= 2:
            pair_key = make_product_key(raw_key[0], raw_key[1])
            by_pair[pair_key] = by_pair.get(pair_key, 0) + count
        elif isinstance(raw_key, str):
            if "::" in raw_key:
                b, n = raw_key.split("::", 1)
                pair_key = make_product_key(b, n)
                by_pair[pair_key] = by_pair.get(pair_key, 0) + count
            else:
                name_key = _normalize_token(raw_key)
                if name_key:
                    by_name[name_key] = by_name.get(name_key, 0) + count
    return by_pair, by_name


def _lookup_clicks(
    item: dict[str, Any],
    by_pair: dict[str, int],
    by_name: dict[str, int],
) -> int:
    pair_key = make_product_key(item.get("brand"), item.get("name"))
    if pair_key in by_pair:
        return by_pair[pair_key]
    name_key = _normalize_token(item.get("name"))
    if name_key in by_name:
        return by_name[name_key]
    return 0


def rerank_products_by_ctr(
    products_by_cat: dict[str, Any],
    click_counts: dict[Any, int] | list[dict[str, Any]] | None,
    season_type: str = "",
    *,
    prior_weight: float = DEFAULT_PRIOR_WEIGHT,
    prior_rate: float = DEFAULT_PRIOR_RATE,
    trending_min_clicks: int = DEFAULT_TRENDING_MIN_CLICKS,
    max_trending_per_cat: int = DEFAULT_MAX_TRENDING_PER_CATEGORY,
) -> dict[str, Any]:
    """Re-rank products within each category using Bayesian-smoothed CTR popularity.

    Returns a new dictionary without mutating ``products_by_cat`` or any nested
    product dicts. Each product receives ``ctr_score`` (float) and ``is_trending``
    (bool). When no clicks exist, original curated order is preserved with
    ``ctr_score == prior_rate`` and ``is_trending == False``.
    """
    if not isinstance(products_by_cat, dict):
        return {}

    safe_prior_weight = max(0.1, float(prior_weight))
    safe_prior_rate = max(0.0, min(1.0, float(prior_rate)))
    safe_min_clicks = max(1, int(trending_min_clicks))
    safe_max_trending = max(1, int(max_trending_per_cat))

    by_pair, by_name = _normalize_click_map(click_counts, season_type=season_type)
    reranked: dict[str, Any] = {}

    for category_key, items in products_by_cat.items():
        if not isinstance(items, list):
            reranked[category_key] = items
            continue

        scored_entries: list[tuple[int, float, int, Any]] = []
        dict_clicks: list[int] = [
            _lookup_clicks(item, by_pair, by_name) if isinstance(item, dict) else 0
            for item in items
        ]
        total_cat_clicks = sum(dict_clicks)
        denom = total_cat_clicks + safe_prior_weight

        for orig_idx, (item, clicks) in enumerate(zip(items, dict_clicks, strict=True)):
            if not isinstance(item, dict):
                scored_entries.append((orig_idx, safe_prior_rate, 0, item))
                continue
            smoothed_ctr = (clicks + safe_prior_weight * safe_prior_rate) / denom
            ctr_score = round(smoothed_ctr, 4)
            item_copy = dict(item)
            item_copy["ctr_score"] = ctr_score
            item_copy["is_trending"] = False
            scored_entries.append((orig_idx, ctr_score, clicks, item_copy))

        # Sort descending by ctr_score, then clicks, preserving original order on ties
        scored_entries.sort(key=lambda entry: (-entry[1], -entry[2], entry[0]))

        trending_assigned = 0
        ordered_items: list[Any] = []
        for _, ctr_score, clicks, item_obj in scored_entries:
            if (
                isinstance(item_obj, dict)
                and trending_assigned < safe_max_trending
                and clicks >= safe_min_clicks
                and ctr_score > safe_prior_rate
            ):
                item_obj["is_trending"] = True
                trending_assigned += 1
            ordered_items.append(item_obj)

        reranked[category_key] = ordered_items

    return reranked
