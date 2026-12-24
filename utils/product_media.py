"""Product image & direct purchase URL enrichment via Naver Shopping Open API."""

from __future__ import annotations

import json
import os
import threading
import time
from collections import OrderedDict
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from utils.logger import get_logger

logger = get_logger("beauty_ai.product_media")

NAVER_SHOP_API_URL = "https://openapi.naver.com/v1/search/shop.json"
REQUEST_TIMEOUT_SECONDS = 3.0
CACHE_TTL_SECONDS = 24 * 60 * 60
CACHE_MAX_ENTRIES = 512

_MALL_CONFIG: dict[str, dict[str, Any]] = {
    "beauty": {
        "keyword": "올리브영",
        "mall_tokens": ("올리브영", "oliveyoung"),
        "host_tokens": ("oliveyoung",),
    },
    "fashion": {
        "keyword": "무신사",
        "mall_tokens": ("무신사", "musinsa"),
        "host_tokens": ("musinsa",),
    },
}

_SEARCH_URL_MARKERS = (
    "/search/",
    "getsearchmain.do",
    "/search/goods",
    "query=",
    "keyword=",
)

_cache_lock = threading.Lock()
_cache: OrderedDict[tuple[str, str, str], tuple[float, dict[str, str] | None]] = OrderedDict()


def clear_cache() -> None:
    """Clear the in-memory product media TTL cache."""
    with _cache_lock:
        _cache.clear()


def _get_naver_credentials() -> tuple[str, str]:
    client_id = (os.getenv("NAVER_CLIENT_ID") or "").strip()
    client_secret = (os.getenv("NAVER_CLIENT_SECRET") or "").strip()
    return client_id, client_secret


def is_naver_shopping_configured() -> bool:
    """Return True when both NAVER_CLIENT_ID and NAVER_CLIENT_SECRET are set."""
    client_id, client_secret = _get_naver_credentials()
    return bool(client_id and client_secret)


def is_safe_https_url(url: str | None) -> bool:
    """Validate that a URL uses https:// with a non-empty host and no whitespace/control chars."""
    raw = (url or "").strip()
    if not raw or any(ch.isspace() or ord(ch) < 32 for ch in raw):
        return False
    parts = urlsplit(raw)
    return parts.scheme.lower() == "https" and bool(parts.hostname)


def is_search_url(url: str | None) -> bool:
    """Return True when the URL is empty or points to a retailer search results page."""
    raw = (url or "").strip()
    if not raw:
        return True
    lowered = raw.lower()
    return any(marker in lowered for marker in _SEARCH_URL_MARKERS)


def _normalize_kind(kind: str) -> str:
    cleaned = (kind or "beauty").strip().lower()
    return cleaned if cleaned in _MALL_CONFIG else "beauty"


def _matches_preferred_mall(mall_name: str, link: str, kind: str) -> bool:
    cfg = _MALL_CONFIG[_normalize_kind(kind)]
    mall_lower = (mall_name or "").strip().lower()
    if any(token in mall_lower for token in cfg["mall_tokens"]):
        return True
    host_lower = (urlsplit(link).hostname or "").lower()
    link_lower = (link or "").lower()
    return any(token in host_lower or token in link_lower for token in cfg["host_tokens"])


def _cache_get(key: tuple[str, str, str]) -> tuple[bool, dict[str, str] | None]:
    now = time.monotonic()
    with _cache_lock:
        entry = _cache.get(key)
        if entry is None:
            return False, None
        expires_at, value = entry
        if expires_at <= now:
            _cache.pop(key, None)
            return False, None
        _cache.move_to_end(key)
        return True, (dict(value) if value is not None else None)


def _cache_set(key: tuple[str, str, str], value: dict[str, str] | None) -> None:
    now = time.monotonic()
    expires_at = now + CACHE_TTL_SECONDS
    stored = dict(value) if value is not None else None
    with _cache_lock:
        if key in _cache:
            _cache.move_to_end(key)
        _cache[key] = (expires_at, stored)
        # Evict expired entries first, then oldest LRU entries beyond max capacity.
        expired_keys = [k for k, (exp, _) in _cache.items() if exp <= now]
        for k in expired_keys:
            _cache.pop(k, None)
        while len(_cache) > CACHE_MAX_ENTRIES:
            _cache.popitem(last=False)


def _select_best_item(items: list[Any], kind: str) -> dict[str, str] | None:
    candidates: list[tuple[int, int, dict[str, str]]] = []
    for idx, raw_item in enumerate(items):
        if not isinstance(raw_item, dict):
            continue
        raw_image = str(raw_item.get("image") or "").strip()
        raw_link = str(raw_item.get("link") or "").strip()
        mall_name = str(raw_item.get("mallName") or "").strip()

        image_url = raw_image if is_safe_https_url(raw_image) else ""
        buy_url = raw_link if is_safe_https_url(raw_link) else ""
        if not image_url and not buy_url:
            continue

        preferred = _matches_preferred_mall(mall_name, buy_url, kind)
        direct_link = bool(buy_url) and not is_search_url(buy_url)

        score = 0
        if preferred:
            score += 100
        if image_url:
            score += 20
        if direct_link:
            score += 10
        elif buy_url:
            score += 2

        candidates.append(
            (
                -score,
                idx,
                {
                    "image_url": image_url,
                    "buy_url": buy_url,
                    "mall_name": mall_name,
                },
            )
        )

    if not candidates:
        return None
    candidates.sort(key=lambda entry: (entry[0], entry[1]))
    return candidates[0][2]


def lookup_product_media(
    brand: str,
    name: str,
    kind: str = "beauty",
) -> dict[str, str] | None:
    """Look up product image and direct purchase URL via Naver Shopping Open API.

    Returns ``{"image_url": ..., "buy_url": ..., "mall_name": ...}`` or ``None``
    when credentials are unset, the query is empty, no safe result is found, or
    a network/API error occurs.
    """
    client_id, client_secret = _get_naver_credentials()
    if not client_id or not client_secret:
        return None

    norm_kind = _normalize_kind(kind)
    clean_brand = (brand or "").strip()
    clean_name = (name or "").strip()
    if not clean_brand and not clean_name:
        return None

    cache_key = (norm_kind, clean_brand.lower(), clean_name.lower())
    hit, cached = _cache_get(cache_key)
    if hit:
        return cached

    mall_keyword = _MALL_CONFIG[norm_kind]["keyword"]
    query = " ".join(part for part in (mall_keyword, clean_brand, clean_name) if part)
    params = urlencode({"query": query, "display": 5, "sort": "sim"})
    url = f"{NAVER_SHOP_API_URL}?{params}"

    request = Request(
        url,
        headers={
            "X-Naver-Client-Id": client_id,
            "X-Naver-Client-Secret": client_secret,
            "Accept": "application/json",
            "User-Agent": "BeautyAIAnalyze/2.0",
        },
        method="GET",
    )

    try:
        with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            raw_body = response.read().decode("utf-8", errors="replace")
        payload = json.loads(raw_body)
    except (HTTPError, URLError, TimeoutError, OSError, ValueError) as exc:
        logger.warning(
            "naver_shopping_lookup_failed",
            extra={"kind": norm_kind, "brand": clean_brand, "error": str(exc)},
        )
        return None

    items = payload.get("items") if isinstance(payload, dict) else None
    result = _select_best_item(items if isinstance(items, list) else [], norm_kind)
    _cache_set(cache_key, result)
    return dict(result) if result is not None else None


def enrich_catalog_media(
    catalog: dict[str, Any],
    kind: str = "beauty",
) -> dict[str, Any]:
    """Return a non-mutating copy of a season catalog enriched with media URLs.

    Skips all external API calls when Naver credentials are not configured so
    offline and test runs incur zero network latency.
    """
    if not isinstance(catalog, dict):
        return {}

    norm_kind = _normalize_kind(kind)
    configured = is_naver_shopping_configured()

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
            if configured:
                existing_image = str(item_copy.get("image_url") or "").strip()
                existing_buy = str(item_copy.get("buy_url") or "").strip()
                needs_image = not existing_image
                needs_buy = is_search_url(existing_buy)

                if needs_image or needs_buy:
                    media = lookup_product_media(
                        str(item_copy.get("brand") or ""),
                        str(item_copy.get("name") or ""),
                        kind=norm_kind,
                    )
                    if media:
                        found_image = media.get("image_url") or ""
                        found_buy = media.get("buy_url") or ""
                        found_mall = media.get("mall_name") or ""

                        if needs_image and found_image:
                            item_copy["image_url"] = found_image

                        if (
                            needs_buy
                            and found_buy
                            and not is_search_url(found_buy)
                            and (
                                _matches_preferred_mall(found_mall, found_buy, norm_kind)
                                or not existing_buy
                            )
                        ):
                            item_copy["buy_url"] = found_buy

            enriched_items.append(item_copy)
        enriched[category_key] = enriched_items

    return enriched
