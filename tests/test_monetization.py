"""Tests for Monetization MVP #1: Affiliate Commerce, ₩2,900 Style Book PDF, and B2B /b2b Page."""

from __future__ import annotations

import json
import logging
import subprocess
import uuid
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

import backend.main as main_mod
from utils.affiliate import (
    COUPANG_PARTNER_BASE_URL,
    build_affiliate_url,
    build_store_affiliate_url,
    detect_affiliate_store,
)
from utils.billing import STYLEBOOK_PRICE_KRW, get_pricing_catalog, verify_stylebook_unlock

ROOT = Path(__file__).resolve().parent.parent
PREMIUM_JS = ROOT / "frontend" / "js" / "premium_result.js"
EMBED_WIDGET_JS = ROOT / "frontend" / "js" / "embed_widget.js"

client = TestClient(main_mod.app)


@pytest.fixture(autouse=True)
def _reset_monetization_state() -> None:
    main_mod._limiter._buckets.clear()
    main_mod._affiliate_click_store.clear()


def _run_node(script: str) -> dict:
    proc = subprocess.run(
        ["node", "-e", script],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


# ─── 1. Affiliate URL Builder (Olive Young, Musinsa, Coupang Partners) ────────


def test_build_store_affiliate_url_oliveyoung_direct_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("OLIVEYOUNG_AFFILIATE_ID", raising=False)
    monkeypatch.setenv("AFFILIATE_UTM_SOURCE", "beauty_ai")

    res = build_store_affiliate_url(
        "oliveyoung",
        "롬앤 쥬시 래스팅 틴트",
        season_type="spring_warm",
        product_id="oy_lip_01",
    )
    assert res["store"] == "oliveyoung"
    assert res["affiliate_active"] is False
    assert res["fallback_direct"] is True
    assert res["utm_source"] == "beauty_ai"
    parsed = urlsplit(res["url"])
    assert parsed.netloc == "www.oliveyoung.co.kr"
    params = parse_qs(parsed.query)
    assert params["query"] == ["롬앤 쥬시 래스팅 틴트"]
    assert params["utm_source"] == ["beauty_ai"]
    assert params["utm_campaign"] == ["spring_warm"]
    assert params["utm_content"] == ["oy_lip_01"]


def test_build_store_affiliate_url_oliveyoung_with_env_affiliate_id(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("OLIVEYOUNG_AFFILIATE_ID", "OY_PARTNER_77")
    res = build_store_affiliate_url(
        "oliveyoung",
        "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A0001",
        season_type="summer_cool",
    )
    assert res["affiliate_active"] is True
    assert res["fallback_direct"] is False
    params = parse_qs(urlsplit(res["url"]).query)
    assert params["aff_id"] == ["OY_PARTNER_77"]
    assert params["goodsNo"] == ["A0001"]


def test_build_store_affiliate_url_musinsa_search_and_affiliate_id(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MUSINSA_AFFILIATE_ID", "MS_PARTNER_99")
    res = build_store_affiliate_url(
        "musinsa",
        "카멜 울 코트",
        season_type="autumn_warm",
        product_id="ms_outer_03",
    )
    assert res["store"] == "musinsa"
    assert res["affiliate_active"] is True
    parsed = urlsplit(res["url"])
    assert parsed.netloc == "www.musinsa.com"
    params = parse_qs(parsed.query)
    assert params["keyword"] == ["카멜 울 코트"]
    assert params["aff_id"] == ["MS_PARTNER_99"]


def test_build_store_affiliate_url_coupang_partners_env_var(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    monkeypatch.setenv("COUPANG_PARTNERS_ID", "AF1234567")
    res = build_store_affiliate_url(
        "coupang",
        "겨울 쿨톤 버건디 립스틱",
        season_type="winter_cool",
    )
    assert res["store"] == "coupang"
    assert res["affiliate_active"] is True
    assert res["url"].startswith(COUPANG_PARTNER_BASE_URL + "?")
    outer = parse_qs(urlsplit(res["url"]).query)
    assert outer["lptag"] == ["AF1234567"]
    inner = parse_qs(urlsplit(outer["url"][0]).query)
    assert inner["q"] == ["겨울 쿨톤 버건디 립스틱"]
    assert inner["utm_campaign"] == ["winter_cool"]


def test_build_affiliate_url_respects_affiliate_utm_source_env(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AFFILIATE_UTM_SOURCE", "beauty_ai_prod")
    monkeypatch.delenv("COUPANG_PARTNERS_ID", raising=False)
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    url = build_affiliate_url("https://www.musinsa.com/products/12345")
    params = parse_qs(urlsplit(url).query)
    assert params["utm_source"] == ["beauty_ai_prod"]


@pytest.mark.parametrize(
    ("store", "query"),
    [
        ("invalid_mall", "립스틱"),
        ("oliveyoung", ""),
        ("musinsa", "javascript:alert(1)"),
        ("coupang", "ftp://coupang.com/file"),
    ],
)
def test_build_store_affiliate_url_rejects_invalid_inputs(store: str, query: str) -> None:
    with pytest.raises(ValueError):
        build_store_affiliate_url(store, query)


def test_detect_affiliate_store_classification() -> None:
    assert detect_affiliate_store("https://www.oliveyoung.co.kr/store/goods/1") == "oliveyoung"
    assert detect_affiliate_store("https://www.musinsa.com/products/1") == "musinsa"
    assert detect_affiliate_store("https://m.coupang.com/vm/products/1") == "coupang"
    assert detect_affiliate_store("https://example.com/item") == "other"


def test_api_affiliate_store_link_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("COUPANG_PARTNERS_ID", raising=False)
    monkeypatch.delenv("COUPANG_PARTNER_ID", raising=False)
    resp = client.get(
        "/api/affiliate/store-link",
        params={"store": "oliveyoung", "q": "코랄 틴트", "season_type": "spring_warm"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["store"] == "oliveyoung"
    assert "www.oliveyoung.co.kr" in body["url"]
    assert "utm_campaign=spring_warm" in body["url"]

    bad = client.get("/api/affiliate/store-link", params={"store": "unknown", "q": "tint"})
    assert bad.status_code == 400


# ─── 2. /api/affiliate/click Telemetry Endpoint ───────────────────────────────


def test_api_affiliate_click_records_ctr_and_logs_event(
    caplog: pytest.LogCaptureFixture,
) -> None:
    analysis_id = str(uuid.uuid4())
    with (
        caplog.at_level(logging.INFO, logger="beauty_ai.api"),
        patch("backend.main.track_product_click") as mock_track,
    ):
        resp = client.post(
            "/api/affiliate/click",
            json={
                "store": "oliveyoung",
                "product_id": "oy_spring_lip_01",
                "season_type": "spring_warm",
                "analysis_id": analysis_id,
                "brand": "롬앤",
                "name": "쥬시 래스팅 틴트",
                "category": "lip",
                "target_url": "https://www.oliveyoung.co.kr/store/goods/1",
            },
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert body["store"] == "oliveyoung"
    assert body["product_id"] == "oy_spring_lip_01"
    assert body["store_clicks"] == 1
    assert body["product_clicks"] == 1
    assert body["total_clicks"] == 1
    assert body["event_id"]

    snap = main_mod._affiliate_click_store.snapshot()
    assert snap["total_clicks"] == 1
    assert snap["by_store"]["oliveyoung"] == 1
    assert any(rec.message == "affiliate_click_tracked" for rec in caplog.records)
    mock_track.assert_called_once()


def test_api_affiliate_click_increments_across_multiple_stores() -> None:
    r1 = client.post(
        "/api/affiliate/click",
        json={"store": "musinsa", "product_id": "ms_coat_1", "season_type": "autumn_warm"},
    )
    r2 = client.post(
        "/api/affiliate/click",
        json={"store": "musinsa", "product_id": "ms_coat_1", "season_type": "autumn_warm"},
    )
    r3 = client.post(
        "/api/affiliate/click",
        json={"store": "coupang", "product_id": "cp_lip_9", "season_type": "winter_cool"},
    )
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 200
    assert r2.json()["store_clicks"] == 2
    assert r2.json()["product_clicks"] == 2
    assert r3.json()["total_clicks"] == 3


@pytest.mark.parametrize(
    "payload",
    [
        {"store": "invalid_store", "product_id": "p1"},
        {"store": "", "product_id": "p1"},
        {"store": "oliveyoung", "product_id": ""},
        {"store": "oliveyoung", "product_id": "x" * 121},
        {"store": "oliveyoung", "product_id": "p1", "season_type": "not_a_season"},
        {"store": "oliveyoung", "product_id": "p1", "analysis_id": "not-a-uuid"},
        {"store": "oliveyoung", "product_id": "p1", "target_url": "javascript:alert(1)"},
    ],
)
def test_api_affiliate_click_validation_rejects_bad_payloads(payload: dict) -> None:
    resp = client.post("/api/affiliate/click", json=payload)
    assert resp.status_code == 400


# ─── 3. Billing Pricing & ₩2,900 Style Book Unlock Flow ───────────────────────


def test_api_billing_pricing_returns_krw_tiers() -> None:
    resp = client.get("/api/billing/pricing")
    assert resp.status_code == 200
    data = resp.json()
    assert data["currency"] == "KRW"
    assert data["stylebook"]["price_krw"] == 2900
    assert data["stylebook"]["sections_count"] == 10
    assert data["stylebook"]["demo_coupon_available"] is True

    plans = {p["name"]: p for p in data["b2b_plans"]}
    assert plans["Starter"]["price_krw"] == 49000
    assert plans["Pro"]["price_krw"] == 99000
    assert get_pricing_catalog()["currency"] == "KRW"


def test_api_stylebook_unlock_with_demo_coupon_beauty2026() -> None:
    resp = client.post(
        "/api/billing/stylebook/unlock",
        json={
            "season_type": "spring_warm",
            "coupon_code": "beauty2026",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["unlocked"] is True
    assert body["method"] == "demo_coupon"
    assert body["coupon_code"] == "BEAUTY2026"
    assert body["amount_paid_krw"] == 0
    assert body["list_price_krw"] == STYLEBOOK_PRICE_KRW
    assert body["sections_count"] == 10
    assert body["unlock_token"].startswith("sbk_")


def test_api_stylebook_unlock_with_toss_payments_stub() -> None:
    resp = client.post(
        "/api/billing/stylebook/unlock",
        json={
            "season_type": "winter_cool",
            "provider": "toss_payments",
            "order_id": "SB-2026-0001",
            "payment_key": "test_toss_key_abc123",
            "amount_krw": 2900,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["unlocked"] is True
    assert body["method"] == "toss_payments"
    assert body["amount_paid_krw"] == 2900
    assert body["order_id"] == "SB-2026-0001"


def test_api_stylebook_unlock_with_portone_stub() -> None:
    res = verify_stylebook_unlock(
        season_type="summer_cool",
        provider="portone",
        order_id="PO-2026-88",
        payment_key="imp_123456789",
        amount_krw=2900,
    )
    assert res["unlocked"] is True
    assert res["method"] == "portone"
    assert res["amount_paid_krw"] == 2900


@pytest.mark.parametrize(
    "payload",
    [
        {"season_type": "invalid_season", "coupon_code": "BEAUTY2026"},
        {"season_type": "spring_warm", "coupon_code": "WRONG999"},
        {"season_type": "spring_warm"},
        {
            "season_type": "spring_warm",
            "provider": "toss_payments",
            "order_id": "ORD-1",
            "payment_key": "test_ok",
            "amount_krw": 1000,
        },
        {
            "season_type": "spring_warm",
            "provider": "toss_payments",
            "order_id": "ORD-1",
            "payment_key": "invalid_prefix_key",
            "amount_krw": 2900,
        },
        {
            "season_type": "spring_warm",
            "provider": "unknown_pg",
            "order_id": "ORD-1",
            "payment_key": "test_key",
            "amount_krw": 2900,
        },
        {
            "season_type": "spring_warm",
            "coupon_code": "BEAUTY2026",
            "analysis_id": "bad-uuid",
        },
    ],
)
def test_api_stylebook_unlock_rejects_invalid_requests(payload: dict) -> None:
    resp = client.post("/api/billing/stylebook/unlock", json=payload)
    assert resp.status_code == 400


# ─── 4. B2B Widget SaaS Self-Serve Onboarding Route (/b2b) ────────────────────


def test_b2b_route_returns_200_with_pricing_and_embed_studio() -> None:
    resp = client.get("/b2b")
    assert resp.status_code == 200
    assert "text/html" in resp.headers.get("content-type", "")
    html = resp.text
    assert "₩49,000" in html
    assert "₩99,000" in html
    assert "Starter" in html
    assert "Pro" in html
    assert "/static/js/embed_widget.js" in html
    assert "b2b-embed-snippet" in html
    assert "b2b-copy-snippet-btn" in html
    assert "/api/widget/config" in html


# ─── 5. Frontend Style Book UI & Embed Widget Customizer (Node.js) ────────────


def test_premium_stylebook_card_modal_and_printable_10_sections() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");
const sandbox = {{ console, URL, window: {{}}, localStorage: {{ getItem: () => null, setItem: () => {{}} }} }};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);
const BP = sandbox.window.BeautyPremium;

const sampleResult = {{
  season_type: "autumn_warm",
  season_detail: "가을 뮤트 웜톤",
  one_line_conclusion: "깊이 있는 테라코타와 카멜이 고급스러운 무드를 살려줍니다.",
  undertone: "옐로우 베이스",
  best_colors: [
    {{ color: "테라코타", hex: "#B85D43" }},
    {{ color: "카멜", hex: "#C49A6C" }},
    {{ color: "올리브", hex: "#6F7347" }},
  ],
}};

const cardHtml = BP.renderPremiumStyleBookCard(sampleResult);
const lockedModalHtml = BP.renderStyleBookModalHtml(sampleResult, null, {{ unlocked: false, couponCode: "" }});
const unlockedModalHtml = BP.renderStyleBookModalHtml(sampleResult, null, {{
  unlocked: true,
  unlockInfo: {{ coupon_code: "BEAUTY2026" }},
}});

console.log(JSON.stringify({{
  sectionCount: BP.STYLEBOOK_SECTIONS.length,
  price: BP.STYLEBOOK_PRICE_KRW,
  coupon: BP.STYLEBOOK_DEMO_COUPON,
  cardHtml,
  lockedModalHtml,
  unlockedModalHtml,
}}));
"""
    out = _run_node(node_script)
    assert out["sectionCount"] == 10
    assert out["price"] == 2900
    assert out["coupon"] == "BEAUTY2026"

    assert "프리미엄 스타일 북 PDF" in out["cardHtml"]
    assert "₩2,900" in out["cardHtml"]
    assert "BEAUTY2026" in out["cardHtml"]
    assert "테라코타" in out["cardHtml"]

    assert "data-stylebook-demo-toggle" in out["lockedModalHtml"]
    assert "data-stylebook-unlock-btn" in out["lockedModalHtml"]

    assert "data-stylebook-print-btn" in out["unlockedModalHtml"]
    assert "data-stylebook-printable" in out["unlockedModalHtml"]
    assert "03. 캡슐 워드로브 12피스" in out["unlockedModalHtml"]
    assert "04. 헤어 컬러" in out["unlockedModalHtml"]
    assert "05. 아이웨어" in out["unlockedModalHtml"]
    assert "06. 메이크업 쉐이드 카드" in out["unlockedModalHtml"]
    assert "10. 올리브영·무신사 쇼핑 체크리스트" in out["unlockedModalHtml"]


def test_stylebook_and_embed_widget_xss_escaping() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const pCode = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");
const wCode = fs.readFileSync({json.dumps(str(EMBED_WIDGET_JS))}, "utf8");
const sandbox = {{ console, URL, window: {{}}, localStorage: {{ getItem: () => null, setItem: () => {{}} }} }};
sandbox.globalThis = sandbox;
vm.runInNewContext(pCode, sandbox);
vm.runInNewContext(wCode, sandbox);

const BP = sandbox.window.BeautyPremium;
const W = sandbox.window.BeautyAIWidget;

const badRes = {{
  season_type: "spring_warm",
  season_detail: '<script>alert(1)</script>',
  one_line_conclusion: '<img src=x onerror=alert(2)>',
  best_colors: [{{ color: '<b>bad</b>', hex: 'javascript:alert(3)' }}],
}};
const sbCombined =
  BP.renderPremiumStyleBookCard(badRes) +
  BP.renderStyleBookModalHtml(badRes, null, {{ unlocked: true }});

const widgetCombined =
  W.renderBadgeHtml({{ season: "spring_warm", brand: '<script>b</script>', accent: 'red;alert(1)' }}) +
  W.renderModalHtml({{ season: "spring_warm", brand: '<script>b</script>', product: '<img src=x onerror=1>', accent: '#123456' }});

console.log(JSON.stringify({{ combined: sbCombined + widgetCombined }}));
"""
    combined = _run_node(node_script)["combined"]
    assert "<script>" not in combined
    assert "<img src=x onerror=" not in combined
    assert "javascript:alert" not in combined
    assert "&lt;script&gt;" in combined
