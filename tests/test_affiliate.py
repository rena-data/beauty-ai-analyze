"""Unit & API tests for affiliate/UTM link attribution and Admin CTR analytics."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

import backend.main as main_mod
from utils.affiliate import (
    COUPANG_PARTNER_BASE_URL,
    build_affiliate_url,
    enrich_product_catalog,
    is_coupang_host,
    summarize_click_ctr,
)


def test_build_affiliate_url_appends_clean_utm_and_preserves_query_and_fragment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    base = "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=%EB%A1%AC%EC%95%A4#top"
    result = build_affiliate_url(base, content="lip")

    parsed = urlsplit(result)
    assert parsed.scheme == "https"
    assert parsed.netloc == "www.oliveyoung.co.kr"
    assert parsed.fragment == "top"
    params = parse_qs(parsed.query)
    assert params["query"] == ["롬앤"]
    assert params["utm_source"] == ["beauty_ai"]
    assert params["utm_medium"] == ["recommendation"]
    assert params["utm_campaign"] == ["personal_color"]
    assert params["utm_content"] == ["lip"]


def test_build_affiliate_url_deduplicates_existing_utm_params(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    base = (
        "https://www.musinsa.com/search/goods?keyword=knit"
        "&utm_source=old_src&utm_medium=old_med&utm_campaign=old_camp&utm_content=old_cnt"
    )
    result = build_affiliate_url(
        base,
        source="beauty_ai",
        medium="recommendation",
        campaign="spring_warm",
        content="top",
    )

    params = parse_qs(urlsplit(result).query)
    assert params["keyword"] == ["knit"]
    assert params["utm_source"] == ["beauty_ai"]
    assert params["utm_medium"] == ["recommendation"]
    assert params["utm_campaign"] == ["spring_warm"]
    assert params["utm_content"] == ["top"]


@pytest.mark.parametrize(
    "unsafe_url",
    [
        "",
        "   ",
        "javascript:alert(1)",
        "JAVASCRIPT:alert(document.cookie)",
        "data:text/html,<script>alert(1)</script>",
        "ftp://example.com/file.zip",
        "//evil.example.com/path",
        "https://",
        "not-a-url",
    ],
)
def test_build_affiliate_url_rejects_unsafe_or_invalid_schemes(unsafe_url: str) -> None:
    with pytest.raises(ValueError):
        build_affiliate_url(unsafe_url)


def test_build_affiliate_url_wraps_with_coupang_partner_id_from_env_or_arg(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    base = "https://www.coupang.com/vp/products/12345?itemId=99"
    monkeypatch.setenv("COUPANG_PARTNER_ID", "AF9876543")

    wrapped = build_affiliate_url(base, campaign="autumn_warm", content="lip")
    assert wrapped.startswith(COUPANG_PARTNER_BASE_URL + "?")
    outer_params = parse_qs(urlsplit(wrapped).query)
    assert outer_params["lptag"] == ["AF9876543"]
    inner_url = outer_params["url"][0]
    inner_params = parse_qs(urlsplit(inner_url).query)
    assert inner_params["itemId"] == ["99"]
    assert inner_params["utm_campaign"] == ["autumn_warm"]
    assert inner_params["utm_content"] == ["lip"]

    # Explicit empty partner_id disables wrapping even if env var is set
    direct = build_affiliate_url(base, partner_id="")
    assert direct.startswith("https://www.coupang.com/vp/products/12345?")


@pytest.mark.parametrize(
    ("url", "expected_wrapped"),
    [
        ("https://coupang.com/vp/products/1", True),
        ("https://www.coupang.com/vp/products/1", True),
        ("https://m.coupang.com/vm/products/1", True),
        ("https://link.coupang.com/a/abc123", True),
        ("https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=tint", False),
        ("https://www.musinsa.com/search/goods?keyword=knit", False),
        ("https://evilcoupang.com/vp/products/1", False),
        ("https://coupang.com.evil.example/vp/products/1", False),
    ],
)
def test_build_affiliate_url_only_wraps_coupang_domains(
    monkeypatch: pytest.MonkeyPatch,
    url: str,
    expected_wrapped: bool,
) -> None:
    monkeypatch.setenv("COUPANG_PARTNER_ID", "AF9876543")
    result = build_affiliate_url(url, campaign="spring_warm")
    assert is_coupang_host(urlsplit(url).hostname) is expected_wrapped
    if expected_wrapped:
        assert result.startswith(COUPANG_PARTNER_BASE_URL + "?")
    else:
        assert urlsplit(result).netloc == urlsplit(url).netloc
        params = parse_qs(urlsplit(result).query)
        assert params["utm_source"] == ["beauty_ai"]
        assert params["utm_campaign"] == ["spring_warm"]


def test_enrich_product_catalog_sanitizes_unsafe_links_and_preserves_structure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    catalog = {
        "lip": [
            {"name": "틴트 A", "brand": "롬앤", "buy_url": "https://example.com/item?id=1"},
            {"name": "악성 링크", "brand": "XSS", "buy_url": "javascript:alert(1)"},
            {"name": "링크 없음", "brand": "무명", "buy_url": ""},
        ]
    }
    enriched = enrich_product_catalog(catalog, season_type="summer_cool")
    assert "utm_campaign=summer_cool" in enriched["lip"][0]["buy_url"]
    assert "utm_content=lip" in enriched["lip"][0]["buy_url"]
    assert enriched["lip"][1]["buy_url"] == ""
    assert enriched["lip"][2]["buy_url"] == ""
    # Original dict is not mutated
    assert "utm_campaign" not in catalog["lip"][0]["buy_url"]


def test_summarize_click_ctr_computes_breakdowns_and_top_5() -> None:
    click_rows = [
        {
            "analysis_id": "a1",
            "season_type": "spring_warm",
            "product_brand": "롬앤",
            "product_name": "더 쥬시 래스팅 틴트",
            "product_category": "lip",
        },
        {
            "analysis_id": "a2",
            "season_type": "spring_warm",
            "product_brand": "롬앤",
            "product_name": "더 쥬시 래스팅 틴트",
            "product_category": "lip",
        },
        {
            "analysis_id": "a2",
            "season_type": "spring_warm",
            "product_brand": "클리오",
            "product_name": "프로 아이 팔레트",
            "product_category": "eye",
        },
        {
            "analysis_id": "a3",
            "season_type": "summer_cool",
            "brand": "페리페라",
            "name": "잉크 무드 글로이",
            "category": "lip",
        },
        {"season_type": "autumn_warm", "brand": "무신사 스탠다드", "name": "셔츠", "category": "상의"},
        {"season_type": "winter_cool", "brand": "힌스", "name": "젤 틴트", "category": "lip"},
        {"season_type": "winter_cool", "brand": "커버낫", "name": "티셔츠", "category": "상의"},
    ]
    summary = summarize_click_ctr(click_rows, total_analyses=20)
    assert summary["total_clicks"] == 7
    assert summary["total_analyses"] == 20
    assert summary["unique_clicked_analyses"] == 3
    assert summary["ctr_pct"] == 35.0
    assert summary["by_category"] == {"lip": 4, "상의": 2, "eye": 1}
    assert summary["by_brand"]["롬앤"] == 2
    assert summary["by_season"]["spring_warm"] == 3
    assert len(summary["top_products"]) == 5
    assert summary["top_products"][0]["brand"] == "롬앤"
    assert summary["top_products"][0]["clicks"] == 2
    assert summary["top_products"][0]["ctr_pct"] == 10.0


def test_summarize_click_ctr_handles_empty_and_zero_analyses() -> None:
    empty = summarize_click_ctr([], total_analyses=0)
    assert empty == {
        "total_clicks": 0,
        "total_analyses": 0,
        "unique_clicked_analyses": 0,
        "ctr_pct": 0.0,
        "by_category": {},
        "by_brand": {},
        "by_season": {},
        "top_products": [],
    }


def test_api_affiliate_link_endpoint(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    resp = api_client.get(
        "/api/affiliate/link",
        params={
            "url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=tint",
            "campaign": "spring_warm",
            "content": "lip",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["partner_enabled"] is False
    params = parse_qs(urlsplit(body["url"]).query)
    assert params["query"] == ["tint"]
    assert params["utm_source"] == ["beauty_ai"]
    assert params["utm_campaign"] == ["spring_warm"]
    assert params["utm_content"] == ["lip"]

    # Rejects javascript: XSS URL with 400
    bad = api_client.get("/api/affiliate/link", params={"url": "javascript:alert(1)"})
    assert bad.status_code == 400

    # With COUPANG_PARTNER_ID enabled: Coupang URL is wrapped, Olive Young stays direct
    monkeypatch.setenv("COUPANG_PARTNER_ID", "AF001122")
    wrapped = api_client.get(
        "/api/affiliate/link",
        params={"url": "https://www.coupang.com/vp/products/1"},
    )
    assert wrapped.status_code == 200
    assert wrapped.json()["partner_enabled"] is True
    assert wrapped.json()["url"].startswith(COUPANG_PARTNER_BASE_URL + "?")

    olive = api_client.get(
        "/api/affiliate/link",
        params={"url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=tint"},
    )
    assert olive.status_code == 200
    assert olive.json()["partner_enabled"] is False
    assert olive.json()["url"].startswith("https://www.oliveyoung.co.kr/")


def test_api_products_enriches_buy_urls_with_utm(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    resp = api_client.get("/api/products/spring_warm?gender=female")
    assert resp.status_code == 200
    data = resp.json()
    first_lip = data["beauty"]["lip"][0]
    params = parse_qs(urlsplit(first_lip["buy_url"]).query)
    assert params["utm_source"] == ["beauty_ai"]
    assert params["utm_campaign"] == ["spring_warm"]
    assert params["utm_content"] == ["lip"]


def test_api_admin_metrics_includes_affiliate_ctr_and_handles_offline_supabase(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ADMIN_SECRET", "ctr-admin-secret")

    # 1) Offline / unconfigured Supabase -> safe empty affiliate_ctr
    monkeypatch.setattr(
        main_mod,
        "get_observability_metrics",
        lambda days=14: {
            "configured": False,
            "days": days,
            "daily_health": [],
            "model_stats": [],
            "conversion_funnel": [],
        },
    )
    resp_offline = api_client.get(
        "/api/admin/metrics?days=14",
        headers={"X-Admin-Key": "ctr-admin-secret"},
    )
    assert resp_offline.status_code == 200
    offline_body = resp_offline.json()
    assert offline_body["affiliate_ctr"]["total_clicks"] == 0
    assert offline_body["affiliate_ctr"]["ctr_pct"] == 0.0
    assert offline_body["affiliate_ctr"]["top_products"] == []

    # 2) Configured Supabase with click rows + out-of-window funnel row excluded from denominator
    today_str = datetime.now(UTC).date().isoformat()
    stale_str = (datetime.now(UTC) - timedelta(days=30)).date().isoformat()
    monkeypatch.setattr(
        main_mod,
        "get_observability_metrics",
        lambda days=14: {
            "configured": True,
            "days": days,
            "daily_health": [],
            "model_stats": [],
            "conversion_funnel": [
                {"date": today_str, "analyses_count": 10},
                {"date": stale_str, "analyses_count": 90},
            ],
        },
    )
    monkeypatch.setattr(
        main_mod,
        "get_recent_product_clicks",
        lambda days=14: [
            {
                "analysis_id": "11111111-1111-1111-1111-111111111111",
                "season_type": "spring_warm",
                "product_brand": "롬앤",
                "product_name": "더 쥬시 래스팅 틴트",
                "product_category": "lip",
            },
            {
                "analysis_id": "22222222-2222-2222-2222-222222222222",
                "season_type": "spring_warm",
                "product_brand": "롬앤",
                "product_name": "더 쥬시 래스팅 틴트",
                "product_category": "lip",
            },
        ],
    )
    resp_online = api_client.get(
        "/api/admin/metrics?days=7",
        headers={"X-Admin-Key": "ctr-admin-secret"},
    )
    assert resp_online.status_code == 200
    ctr = resp_online.json()["affiliate_ctr"]
    assert ctr["total_clicks"] == 2
    assert ctr["total_analyses"] == 10
    assert ctr["ctr_pct"] == 20.0
    assert ctr["top_products"][0]["brand"] == "롬앤"
    assert ctr["top_products"][0]["clicks"] == 2


def test_admin_html_contains_affiliate_ctr_section_without_innerhtml(api_client: TestClient) -> None:
    resp = api_client.get("/admin")
    assert resp.status_code == 200
    body = resp.text
    assert "🛍️ 추천 클릭 · CTR" in body
    assert "affiliate-ctr-body" in body
    assert "affiliate_ctr" in body
    assert "textContent" in body
    assert "innerHTML" not in body


def test_get_recent_product_clicks_paginates_and_handles_errors(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    from types import SimpleNamespace

    import utils.supabase_client as sb

    # Unconfigured
    monkeypatch.setattr(sb, "get_client", lambda: None)
    assert sb.get_recent_product_clicks(days=7) == []

    # Paginated query across 3 pages (page_size=2, 5 total rows)
    all_rows = [
        {"id": idx, "product_brand": "롬앤", "product_name": f"틴트 {idx}", "product_category": "lip"}
        for idx in range(1, 6)
    ]
    requested_ranges: list[tuple[int, int]] = []

    class _Query:
        def __init__(self, rows: list[dict], fail: bool = False) -> None:
            self._rows = rows
            self._fail = fail
            self._start = 0
            self._end = len(rows) - 1

        def select(self, *_args, **_kwargs):
            return self

        def gte(self, *_args, **_kwargs):
            return self

        def order(self, *_args, **_kwargs):
            return self

        def range(self, start: int, end: int):
            self._start = start
            self._end = end
            requested_ranges.append((start, end))
            return self

        def execute(self):
            if self._fail:
                raise RuntimeError("db error")
            return SimpleNamespace(data=self._rows[self._start : self._end + 1])

    class _Client:
        def __init__(self, rows: list[dict], fail: bool = False) -> None:
            self._rows = rows
            self._fail = fail

        def table(self, _name: str):
            return _Query(rows=self._rows, fail=self._fail)

    monkeypatch.setattr(sb, "get_client", lambda: _Client(rows=all_rows))
    fetched = sb.get_recent_product_clicks(days=14, page_size=2, max_pages=10)
    assert fetched == all_rows
    assert requested_ranges == [(0, 1), (2, 3), (4, 5)]

    # Truncation warning when max_pages cap is hit with full pages
    prev_prop = sb.logger.propagate
    sb.logger.propagate = True
    try:
        with caplog.at_level(logging.WARNING, logger="beauty_ai.supabase"):
            capped = sb.get_recent_product_clicks(days=14, page_size=2, max_pages=2)
    finally:
        sb.logger.propagate = prev_prop
    assert len(capped) == 4
    assert any("supabase_recent_product_clicks_truncated" in rec.message for rec in caplog.records)

    # Error fallback returns []
    monkeypatch.setattr(sb, "get_client", lambda: _Client(rows=[], fail=True))
    assert sb.get_recent_product_clicks(days=14) == []
