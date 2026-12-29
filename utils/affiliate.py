"""Affiliate / UTM link attribution & click CTR analytics helpers."""

from __future__ import annotations

import os
import threading
import uuid
from collections import Counter, defaultdict, deque
from datetime import UTC, datetime
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

ALLOWED_SCHEMES = frozenset({"http", "https"})
COUPANG_PARTNER_BASE_URL = "https://link.coupang.com/re/AFFSDP"
SUPPORTED_AFFILIATE_STORES = frozenset({"oliveyoung", "musinsa", "coupang"})
_STORE_SEARCH_SPEC: dict[str, tuple[str, str]] = {
    "oliveyoung": ("https://www.oliveyoung.co.kr/store/search/getSearchMain.do", "query"),
    "musinsa": ("https://www.musinsa.com/search/goods", "keyword"),
    "coupang": ("https://www.coupang.com/np/search", "q"),
}


def is_coupang_host(hostname: str | None) -> bool:
    """Return True only when ``hostname`` is coupang.com or one of its subdomains."""
    host = (hostname or "").strip().lower().rstrip(".")
    return host == "coupang.com" or host.endswith(".coupang.com")


def is_oliveyoung_host(hostname: str | None) -> bool:
    """Return True only when ``hostname`` is oliveyoung.co.kr or one of its subdomains."""
    host = (hostname or "").strip().lower().rstrip(".")
    return host == "oliveyoung.co.kr" or host.endswith(".oliveyoung.co.kr")


def is_musinsa_host(hostname: str | None) -> bool:
    """Return True only when ``hostname`` is musinsa.com or one of its subdomains."""
    host = (hostname or "").strip().lower().rstrip(".")
    return host == "musinsa.com" or host.endswith(".musinsa.com")


def detect_affiliate_store(url: str) -> str:
    """Detect supported affiliate store name from an HTTP(S) URL hostname."""
    parts = urlsplit((url or "").strip())
    host = parts.hostname
    if is_oliveyoung_host(host):
        return "oliveyoung"
    if is_musinsa_host(host):
        return "musinsa"
    if is_coupang_host(host):
        return "coupang"
    return "other"


def _resolve_utm_source(source: str | None) -> str:
    if source is not None:
        return source.strip()
    env_source = os.getenv("AFFILIATE_UTM_SOURCE", "").strip()
    return env_source or "beauty_ai"


def _resolve_coupang_partner_id(partner_id: str | None) -> str:
    if partner_id is not None:
        return partner_id.strip()
    return (os.getenv("COUPANG_PARTNERS_ID") or os.getenv("COUPANG_PARTNER_ID") or "").strip()


def build_affiliate_url(
    base_url: str,
    *,
    partner_id: str | None = None,
    source: str | None = None,
    medium: str = "recommendation",
    campaign: str = "personal_color",
    content: str | None = None,
) -> str:
    """Validate an outbound URL, attach UTM params, and optionally wrap for affiliate partners.

    Args:
        base_url: Target product URL. Must use ``http`` or ``https`` with a valid host.
        partner_id: Optional affiliate partner ID. If ``None``, reads ``COUPANG_PARTNERS_ID``
            (or legacy ``COUPANG_PARTNER_ID``) from environment variables. If empty/unset,
            falls back to the UTM-tagged direct URL.
        source: ``utm_source`` value. Defaults to ``AFFILIATE_UTM_SOURCE`` or ``"beauty_ai"``.
        medium: ``utm_medium`` value.
        campaign: ``utm_campaign`` value.
        content: Optional ``utm_content`` value.

    Returns:
        Safe UTM-tagged URL, optionally wrapped in a Coupang Partners redirect URL
        or tagged with Olive Young / Musinsa affiliate IDs when configured via env vars.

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
    resolved_source = _resolve_utm_source(source)
    if resolved_source:
        utm_updates["utm_source"] = resolved_source
    if medium and medium.strip():
        utm_updates["utm_medium"] = medium.strip()
    if campaign and campaign.strip():
        utm_updates["utm_campaign"] = campaign.strip()
    if content is not None and content.strip():
        utm_updates["utm_content"] = content.strip()

    if is_oliveyoung_host(parts.hostname):
        oy_aff = os.getenv("OLIVEYOUNG_AFFILIATE_ID", "").strip()
        if oy_aff:
            utm_updates["aff_id"] = oy_aff
    elif is_musinsa_host(parts.hostname):
        ms_aff = os.getenv("MUSINSA_AFFILIATE_ID", "").strip()
        if ms_aff:
            utm_updates["aff_id"] = ms_aff

    existing_params = parse_qsl(parts.query, keep_blank_values=True)
    filtered_params = [(k, v) for k, v in existing_params if k not in utm_updates]
    merged_params = filtered_params + list(utm_updates.items())
    new_query = urlencode(merged_params)
    utm_url = urlunsplit((scheme, parts.netloc, parts.path, new_query, parts.fragment))

    resolved_partner_id = _resolve_coupang_partner_id(partner_id)
    if not resolved_partner_id or not is_coupang_host(parts.hostname):
        return utm_url

    partner_query = urlencode(
        [
            ("lptag", resolved_partner_id),
            ("url", utm_url),
        ]
    )
    return f"{COUPANG_PARTNER_BASE_URL}?{partner_query}"


def build_store_affiliate_url(
    store: str,
    query_or_url: str,
    *,
    season_type: str = "",
    product_id: str = "",
    partner_id: str | None = None,
    source: str | None = None,
    medium: str = "recommendation",
) -> dict[str, Any]:
    """Build an affiliate-ready outbound URL for Olive Young, Musinsa, or Coupang.

    Accepts either a direct product URL or a search query string, falling back safely
    to the store's direct search/product URL with UTM attribution when partner env vars
    are not configured.
    """
    clean_store = (store or "").strip().lower()
    if clean_store not in SUPPORTED_AFFILIATE_STORES:
        raise ValueError(f"지원하지 않는 제휴 스토어입니다: {store}")

    raw = (query_or_url or "").strip()
    if not raw:
        raise ValueError("검색어 또는 상품 URL이 비어 있습니다.")

    lowered = raw.lower()
    if lowered.startswith(("http://", "https://")):
        base_url = raw
    elif "://" in raw or lowered.startswith(("javascript:", "data:", "vbscript:")):
        raise ValueError("http 또는 https 형식의 유효한 URL만 허용됩니다.")
    else:
        search_base, param_name = _STORE_SEARCH_SPEC[clean_store]
        base_url = f"{search_base}?{urlencode([(param_name, raw)])}"

    campaign = season_type.strip() or "personal_color"
    content = product_id.strip() or clean_store
    final_url = build_affiliate_url(
        base_url,
        partner_id=partner_id,
        source=source,
        medium=medium,
        campaign=campaign,
        content=content,
    )

    affiliate_active = False
    if clean_store == "coupang":
        affiliate_active = final_url.startswith(COUPANG_PARTNER_BASE_URL + "?")
    elif clean_store == "oliveyoung":
        affiliate_active = bool(os.getenv("OLIVEYOUNG_AFFILIATE_ID", "").strip())
    elif clean_store == "musinsa":
        affiliate_active = bool(os.getenv("MUSINSA_AFFILIATE_ID", "").strip())

    return {
        "store": clean_store,
        "url": final_url,
        "affiliate_active": affiliate_active,
        "fallback_direct": not affiliate_active,
        "utm_source": _resolve_utm_source(source),
    }


class AffiliateClickStore:
    """Thread-safe bounded in-memory CTR attribution store for affiliate clicks."""

    def __init__(self, max_events: int = 5000) -> None:
        self._lock = threading.Lock()
        self._events: deque[dict[str, Any]] = deque(maxlen=max(100, int(max_events)))
        self._by_store: Counter[str] = Counter()
        self._by_product: Counter[str] = Counter()
        self._by_season: Counter[str] = Counter()
        self._total: int = 0

    def record(
        self,
        *,
        store: str,
        product_id: str,
        season_type: str = "",
        analysis_id: str | None = None,
        target_url: str = "",
        brand: str = "",
        name: str = "",
        category: str = "",
    ) -> dict[str, Any]:
        event_id = str(uuid.uuid4())
        ts = datetime.now(UTC).isoformat()
        event = {
            "event_id": event_id,
            "timestamp": ts,
            "store": store,
            "product_id": product_id,
            "season_type": season_type,
            "analysis_id": analysis_id,
            "target_url": target_url,
            "brand": brand,
            "name": name,
            "category": category,
        }
        with self._lock:
            self._events.append(event)
            self._by_store[store] += 1
            self._by_product[product_id] += 1
            if season_type:
                self._by_season[season_type] += 1
            self._total += 1
            store_clicks = self._by_store[store]
            product_clicks = self._by_product[product_id]
            total_clicks = self._total

        return {
            "event_id": event_id,
            "timestamp": ts,
            "store": store,
            "product_id": product_id,
            "store_clicks": store_clicks,
            "product_clicks": product_clicks,
            "total_clicks": total_clicks,
        }

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "total_clicks": self._total,
                "by_store": _sorted_counts(self._by_store),
                "by_season": _sorted_counts(self._by_season),
                "top_product_ids": [
                    {"product_id": pid, "clicks": cnt}
                    for pid, cnt in self._by_product.most_common(10)
                ],
                "buffered_events": len(self._events),
            }

    def clear(self) -> None:
        with self._lock:
            self._events.clear()
            self._by_store.clear()
            self._by_product.clear()
            self._by_season.clear()
            self._total = 0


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
