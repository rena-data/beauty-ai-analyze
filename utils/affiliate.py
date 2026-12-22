"""Affiliate / UTM link attribution & click CTR analytics helpers."""

from __future__ import annotations

import os
from collections import Counter, defaultdict
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

ALLOWED_SCHEMES = frozenset({"http", "https"})
COUPANG_PARTNER_BASE_URL = "https://link.coupang.com/re/AFFSDP"


def is_coupang_host(hostname: str | None) -> bool:
    """Return True only when ``hostname`` is coupang.com or one of its subdomains."""
    host = (hostname or "").strip().lower().rstrip(".")
    return host == "coupang.com" or host.endswith(".coupang.com")


def build_affiliate_url(
    base_url: str,
    *,
    partner_id: str | None = None,
    source: str = "beauty_ai",
    medium: str = "recommendation",
    campaign: str = "personal_color",
    content: str | None = None,
) -> str:
    """Validate an outbound URL, attach UTM params, and optionally wrap for Coupang Partners.

    Args:
        base_url: Target product URL. Must use ``http`` or ``https`` with a valid host.
        partner_id: Optional affiliate partner ID. If ``None``, reads ``COUPANG_PARTNER_ID``
            from environment variables. If empty/unset, falls back to the UTM-tagged direct URL.
        source: ``utm_source`` value.
        medium: ``utm_medium`` value.
        campaign: ``utm_campaign`` value.
        content: Optional ``utm_content`` value.

    Returns:
        Safe UTM-tagged URL, optionally wrapped in a Coupang Partners redirect URL.

    Raises:
        ValueError: If ``base_url`` is empty, malformed, or uses a disallowed scheme
            (e.g. ``javascript:``, ``data:``, ``ftp:``).
    """
    cleaned_url = (base_url or "").strip()
    if not cleaned_url:
        raise ValueError("URL이 비어 있습니다.")

    parts = urlsplit(cleaned_url)
    scheme = parts.scheme.lower()
    if scheme not in ALLOWED_SCHEMES or not parts.netloc:
        raise ValueError("http 또는 https 형식의 유효한 URL만 허용됩니다.")

    utm_updates: dict[str, str] = {}
    if source and source.strip():
        utm_updates["utm_source"] = source.strip()
    if medium and medium.strip():
        utm_updates["utm_medium"] = medium.strip()
    if campaign and campaign.strip():
        utm_updates["utm_campaign"] = campaign.strip()
    if content is not None and content.strip():
        utm_updates["utm_content"] = content.strip()

    existing_params = parse_qsl(parts.query, keep_blank_values=True)
    filtered_params = [(k, v) for k, v in existing_params if k not in utm_updates]
    merged_params = filtered_params + list(utm_updates.items())
    new_query = urlencode(merged_params)
    utm_url = urlunsplit((scheme, parts.netloc, parts.path, new_query, parts.fragment))

    resolved_partner_id = (
        partner_id if partner_id is not None else os.getenv("COUPANG_PARTNER_ID", "")
    ).strip()
    if not resolved_partner_id or not is_coupang_host(parts.hostname):
        return utm_url

    partner_query = urlencode(
        [
            ("lptag", resolved_partner_id),
            ("url", utm_url),
        ]
    )
    return f"{COUPANG_PARTNER_BASE_URL}?{partner_query}"


def enrich_product_catalog(
    catalog: dict[str, Any],
    *,
    season_type: str = "",
    partner_id: str | None = None,
) -> dict[str, Any]:
    """Return a copy of a season product catalog with safe UTM/affiliate ``buy_url`` links."""
    if not isinstance(catalog, dict):
        return {}

    campaign = season_type.strip() or "personal_color"
    enriched: dict[str, Any] = {}
    for category_key, items in catalog.items():
        if not isinstance(items, list):
            enriched[category_key] = items
            continue

        enriched_items: list[Any] = []
        for item in items:
            if not isinstance(item, dict):
                enriched_items.append(item)
                continue
            item_copy = dict(item)
            raw_url = str(item_copy.get("buy_url") or "").strip()
            if raw_url:
                try:
                    item_copy["buy_url"] = build_affiliate_url(
                        raw_url,
                        partner_id=partner_id,
                        campaign=campaign,
                        content=str(category_key),
                    )
                except ValueError:
                    item_copy["buy_url"] = ""
            enriched_items.append(item_copy)
        enriched[category_key] = enriched_items
    return enriched


def _sorted_counts(counter: Counter[str]) -> dict[str, int]:
    return dict(sorted(counter.items(), key=lambda kv: (-kv[1], kv[0])))


def summarize_click_ctr(
    click_rows: list[dict[str, Any]],
    total_analyses: int,
) -> dict[str, Any]:
    """Compute overall CTR, category/brand/season breakdowns, and top 5 clicked products."""
    safe_analyses = max(0, int(total_analyses or 0))
    rows = list(click_rows or [])
    total_clicks = len(rows)
    ctr_pct = round((total_clicks / safe_analyses) * 100, 2) if safe_analyses > 0 else 0.0

    by_category: Counter[str] = Counter()
    by_brand: Counter[str] = Counter()
    by_season: Counter[str] = Counter()
    product_counts: Counter[tuple[str, str, str]] = Counter()
    product_seasons: dict[tuple[str, str, str], Counter[str]] = defaultdict(Counter)
    unique_analyses: set[str] = set()

    for row in rows:
        if not isinstance(row, dict):
            continue
        brand = str(row.get("product_brand") or row.get("brand") or "").strip() or "unknown"
        name = str(row.get("product_name") or row.get("name") or "").strip() or "unknown"
        category = str(row.get("product_category") or row.get("category") or "").strip() or "unknown"
        season = str(row.get("season_type") or "").strip() or "unknown"

        by_brand[brand] += 1
        by_category[category] += 1
        by_season[season] += 1

        product_key = (brand, name, category)
        product_counts[product_key] += 1
        product_seasons[product_key][season] += 1

        analysis_id = str(row.get("analysis_id") or "").strip()
        if analysis_id:
            unique_analyses.add(analysis_id)

    sorted_products = sorted(
        product_counts.items(),
        key=lambda item: (-item[1], item[0][0], item[0][1], item[0][2]),
    )[:5]

    top_products: list[dict[str, Any]] = []
    for (brand, name, category), count in sorted_products:
        season_counter = product_seasons[(brand, name, category)]
        top_season = sorted(season_counter.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        top_products.append(
            {
                "brand": brand,
                "name": name,
                "category": category,
                "season_type": top_season,
                "clicks": count,
                "share_pct": round((count / total_clicks) * 100, 2) if total_clicks > 0 else 0.0,
                "ctr_pct": round((count / safe_analyses) * 100, 2) if safe_analyses > 0 else 0.0,
            }
        )

    return {
        "total_clicks": total_clicks,
        "total_analyses": safe_analyses,
        "unique_clicked_analyses": len(unique_analyses),
        "ctr_pct": ctr_pct,
        "by_category": _sorted_counts(by_category),
        "by_brand": _sorted_counts(by_brand),
        "by_season": _sorted_counts(by_season),
        "top_products": top_products,
    }
