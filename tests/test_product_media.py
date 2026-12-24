"""Offline unit & integration tests for Naver Shopping media enrichment & productCard UI."""

from __future__ import annotations

import copy
import json
import subprocess
from pathlib import Path
from typing import Any
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

import scripts.sync_product_catalog as sync_script
import utils.product_media as pm

ROOT = Path(__file__).resolve().parent.parent


class _FakeHTTPResponse:
    def __init__(self, payload: dict[str, Any]) -> None:
        self._body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> _FakeHTTPResponse:
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
        return False


@pytest.fixture(autouse=True)
def _clean_media_env(monkeypatch: pytest.MonkeyPatch) -> None:
    pm.clear_cache()
    monkeypatch.delenv("NAVER_CLIENT_ID", raising=False)
    monkeypatch.delenv("NAVER_CLIENT_SECRET", raising=False)


def test_offline_graceful_noop_when_credentials_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    called = False

    def _fail_urlopen(*args: Any, **kwargs: Any) -> Any:
        nonlocal called
        called = True
        raise AssertionError("urlopen must not be called without credentials")

    monkeypatch.setattr(pm, "urlopen", _fail_urlopen)

    assert pm.is_naver_shopping_configured() is False
    assert pm.lookup_product_media("롬앤", "더 쥬시 래스팅 틴트", kind="beauty") is None

    catalog = {
        "lip": [
            {
                "brand": "롬앤",
                "name": "더 쥬시 래스팅 틴트",
                "image_url": "",
                "buy_url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=test",
            }
        ]
    }
    snapshot = copy.deepcopy(catalog)
    enriched = pm.enrich_catalog_media(catalog, kind="beauty")

    assert called is False
    assert enriched == snapshot
    assert enriched is not catalog
    assert enriched["lip"][0] is not catalog["lip"][0]


def test_lookup_prioritizes_oliveyoung_for_beauty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    captured_requests: list[Any] = []
    payload = {
        "items": [
            {
                "title": "롬앤 더 쥬시 래스팅 틴트",
                "mallName": "일반쇼핑몰",
                "image": "https://cdn.generic.example.com/generic.jpg",
                "link": "https://generic.example.com/product/1",
            },
            {
                "title": "롬앤 더 쥬시 래스팅 틴트 #23",
                "mallName": "올리브영",
                "image": "https://image.oliveyoung.co.kr/uploads/images/goods/10/A0000001.jpg",
                "link": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A0000001",
            },
        ]
    }

    def _fake_urlopen(req: Any, timeout: float = 0) -> _FakeHTTPResponse:
        captured_requests.append((req, timeout))
        return _FakeHTTPResponse(payload)

    monkeypatch.setattr(pm, "urlopen", _fake_urlopen)

    res = pm.lookup_product_media("롬앤", "더 쥬시 래스팅 틴트", kind="beauty")
    assert res is not None
    assert res["mall_name"] == "올리브영"
    assert res["image_url"] == "https://image.oliveyoung.co.kr/uploads/images/goods/10/A0000001.jpg"
    assert res["buy_url"] == "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A0000001"

    assert len(captured_requests) == 1
    req, timeout = captured_requests[0]
    assert timeout == pm.REQUEST_TIMEOUT_SECONDS
    assert req.get_header("X-naver-client-id") == "test-id"
    assert req.get_header("X-naver-client-secret") == "test-secret"
    qs = parse_qs(urlsplit(req.full_url).query)
    assert "올리브영" in qs["query"][0]
    assert "롬앤" in qs["query"][0]


def test_lookup_prioritizes_musinsa_for_fashion(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    payload = {
        "items": [
            {
                "title": "릴렉스 핏 크루넥 티셔츠",
                "mallName": "오픈마켓",
                "image": "https://cdn.other.example.com/tee.jpg",
                "link": "https://other.example.com/item/9",
            },
            {
                "title": "무신사 스탠다드 릴렉스 핏 크루넥 반팔 티셔츠",
                "mallName": "무신사 스토어",
                "image": "https://image.msscdn.net/images/goods_img/20250101/123456/123456_1_500.jpg",
                "link": "https://www.musinsa.com/products/123456",
            },
        ]
    }
    captured_urls: list[str] = []

    def _fake_urlopen(req: Any, timeout: float = 0) -> _FakeHTTPResponse:
        captured_urls.append(req.full_url)
        return _FakeHTTPResponse(payload)

    monkeypatch.setattr(pm, "urlopen", _fake_urlopen)

    res = pm.lookup_product_media("무신사 스탠다드", "릴렉스 핏 크루넥 반팔 티셔츠", kind="fashion")
    assert res is not None
    assert "무신사" in res["mall_name"]
    assert res["image_url"] == "https://image.msscdn.net/images/goods_img/20250101/123456/123456_1_500.jpg"
    assert res["buy_url"] == "https://www.musinsa.com/products/123456"
    qs = parse_qs(urlsplit(captured_urls[0]).query)
    assert "무신사" in qs["query"][0]


def test_lookup_rejects_unsafe_urls(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    payload = {
        "items": [
            {
                "mallName": "올리브영",
                "image": "javascript:alert(1)",
                "link": "data:text/html,<script>alert(1)</script>",
            },
            {
                "mallName": "올리브영",
                "image": "http://insecure.oliveyoung.co.kr/a.jpg",
                "link": "http://www.oliveyoung.co.kr/store/goods/1",
            },
            {
                "mallName": "올리브영",
                "image": "https://image.oliveyoung.co.kr/safe.jpg",
                "link": "javascript:void(0)",
            },
        ]
    }

    monkeypatch.setattr(pm, "urlopen", lambda req, timeout=0: _FakeHTTPResponse(payload))

    res = pm.lookup_product_media("롬앤", "안전성 테스트", kind="beauty")
    assert res is not None
    assert res["image_url"] == "https://image.oliveyoung.co.kr/safe.jpg"
    assert res["buy_url"] == ""

    assert pm.is_safe_https_url("https://example.com/a.png") is True
    assert pm.is_safe_https_url("http://example.com/a.png") is False
    assert pm.is_safe_https_url("javascript:alert(1)") is False
    assert pm.is_safe_https_url("https://example.com/bad url") is False


def test_ttl_cache_hit_and_network_error_recovery(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    call_count = 0

    def _flaky_then_ok(req: Any, timeout: float = 0) -> _FakeHTTPResponse:
        nonlocal call_count
        call_count += 1
        if call_count == 1:
            raise URLError("temporary dns error")
        return _FakeHTTPResponse(
            {
                "items": [
                    {
                        "mallName": "올리브영",
                        "image": "https://image.oliveyoung.co.kr/ok.jpg",
                        "link": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A99",
                    }
                ]
            }
        )

    monkeypatch.setattr(pm, "urlopen", _flaky_then_ok)

    # First call fails -> returns None and does NOT cache the transient error
    assert pm.lookup_product_media("클리오", "킬 커버 쿠션", kind="beauty") is None
    assert call_count == 1

    # Second call succeeds -> caches result
    res1 = pm.lookup_product_media("클리오", "킬 커버 쿠션", kind="beauty")
    assert res1 is not None
    assert res1["image_url"] == "https://image.oliveyoung.co.kr/ok.jpg"
    assert call_count == 2

    # Third call hits TTL cache -> no extra network call
    res2 = pm.lookup_product_media("클리오", "킬 커버 쿠션", kind="beauty")
    assert res2 == res1
    assert call_count == 2


def test_enrich_catalog_media_non_mutating_and_selective_upgrade(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    def _fake_lookup(brand: str, name: str, kind: str = "beauty") -> dict[str, str] | None:
        return {
            "image_url": "https://image.oliveyoung.co.kr/enriched.jpg",
            "buy_url": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A123",
            "mall_name": "올리브영",
        }

    monkeypatch.setattr(pm, "lookup_product_media", _fake_lookup)

    original = {
        "lip": [
            {
                "brand": "롬앤",
                "name": "검색링크 상품",
                "image_url": "",
                "buy_url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=romand",
            },
            {
                "brand": "힌스",
                "name": "이미 직링크 상품",
                "image_url": "https://image.oliveyoung.co.kr/existing.jpg",
                "buy_url": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=EXISTING",
            },
        ]
    }
    before = copy.deepcopy(original)

    enriched = pm.enrich_catalog_media(original, kind="beauty")

    # Original input is never mutated
    assert original == before

    # Search-page item got both image_url and direct buy_url
    assert enriched["lip"][0]["image_url"] == "https://image.oliveyoung.co.kr/enriched.jpg"
    assert (
        enriched["lip"][0]["buy_url"]
        == "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A123"
    )

    # Already-complete direct-link item is preserved untouched
    assert enriched["lip"][1]["image_url"] == "https://image.oliveyoung.co.kr/existing.jpg"
    assert (
        enriched["lip"][1]["buy_url"]
        == "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=EXISTING"
    )


def test_api_products_endpoint_integrates_media_enrichment(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 1) Offline mode: credentials unset -> 0 calls to urlopen
    monkeypatch.setattr(
        pm,
        "urlopen",
        lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("should not call urlopen")),
    )
    resp_offline = api_client.get("/api/products/spring_warm")
    assert resp_offline.status_code == 200
    body_offline = resp_offline.json()
    assert "lip" in body_offline["beauty"]
    assert "top" in body_offline["fashion"]

    # 2) Configured mode: enriches image_url & direct buy_url + preserves UTM tagging
    monkeypatch.setenv("NAVER_CLIENT_ID", "test-id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "test-secret")

    def _fake_urlopen(req: Any, timeout: float = 0) -> _FakeHTTPResponse:
        qs = parse_qs(urlsplit(req.full_url).query)
        q = qs["query"][0]
        if "무신사" in q:
            return _FakeHTTPResponse(
                {
                    "items": [
                        {
                            "mallName": "무신사",
                            "image": "https://image.msscdn.net/test-fashion.jpg",
                            "link": "https://www.musinsa.com/products/999001",
                        }
                    ]
                }
            )
        return _FakeHTTPResponse(
            {
                "items": [
                    {
                        "mallName": "올리브영",
                        "image": "https://image.oliveyoung.co.kr/test-beauty.jpg",
                        "link": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A777",
                    }
                ]
            }
        )

    monkeypatch.setattr(pm, "urlopen", _fake_urlopen)

    resp_online = api_client.get("/api/products/spring_warm")
    assert resp_online.status_code == 200
    body_online = resp_online.json()

    first_lip = body_online["beauty"]["lip"][0]
    assert first_lip["image_url"] == "https://image.oliveyoung.co.kr/test-beauty.jpg"
    assert "getGoodsDetail.do?goodsNo=A777" in first_lip["buy_url"]
    assert "utm_source=beauty_ai" in first_lip["buy_url"]
    assert "utm_campaign=spring_warm" in first_lip["buy_url"]

    first_top = body_online["fashion"]["top"][0]
    assert first_top["image_url"] == "https://image.msscdn.net/test-fashion.jpg"
    assert "www.musinsa.com/products/999001" in first_top["buy_url"]
    assert "utm_source=beauty_ai" in first_top["buy_url"]


def test_sync_product_catalog_cli_dry_run_and_limit(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    beauty_file = tmp_path / "beauty_products.json"
    fashion_file = tmp_path / "fashion_products.json"

    beauty_data = {
        "spring_warm": {
            "lip": [
                {
                    "brand": "롬앤",
                    "name": "립 A",
                    "image_url": "",
                    "buy_url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=a",
                },
                {
                    "brand": "페리페라",
                    "name": "립 B",
                    "image_url": "",
                    "buy_url": "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=b",
                },
            ]
        }
    }
    fashion_data = {
        "spring_warm": {
            "top": [
                {
                    "brand": "무신사 스탠다드",
                    "name": "티셔츠 A",
                    "image_url": "",
                    "buy_url": "https://www.musinsa.com/search/goods?keyword=a",
                }
            ]
        }
    }
    beauty_file.write_text(json.dumps(beauty_data, ensure_ascii=False), encoding="utf-8")
    fashion_file.write_text(json.dumps(fashion_data, ensure_ascii=False), encoding="utf-8")

    # Without credentials CLI returns 1
    assert sync_script.main(["--data-dir", str(tmp_path), "--dry-run"]) == 1

    monkeypatch.setenv("NAVER_CLIENT_ID", "id")
    monkeypatch.setenv("NAVER_CLIENT_SECRET", "secret")

    def _fake_lookup(brand: str, name: str, kind: str = "beauty") -> dict[str, str]:
        if kind == "fashion":
            return {
                "image_url": "https://image.msscdn.net/cli.jpg",
                "buy_url": "https://www.musinsa.com/products/555",
                "mall_name": "무신사",
            }
        return {
            "image_url": "https://image.oliveyoung.co.kr/cli.jpg",
            "buy_url": "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=CLI1",
            "mall_name": "올리브영",
        }

    monkeypatch.setattr(sync_script, "lookup_product_media", _fake_lookup)

    # Dry-run with --limit 1 does not modify files on disk
    rc_dry = sync_script.main(["--data-dir", str(tmp_path), "--dry-run", "--limit", "1"])
    assert rc_dry == 0
    assert json.loads(beauty_file.read_text(encoding="utf-8")) == beauty_data

    # Real sync with --limit 2 updates only the first 2 items
    stats = sync_script.sync_catalogs(tmp_path, dry_run=False, limit=2)
    assert stats["items_inspected"] == 2
    assert stats["images_added"] == 2
    assert stats["urls_upgraded"] == 2

    updated_beauty = json.loads(beauty_file.read_text(encoding="utf-8"))
    assert updated_beauty["spring_warm"]["lip"][0]["image_url"] == "https://image.oliveyoung.co.kr/cli.jpg"
    assert (
        updated_beauty["spring_warm"]["lip"][0]["buy_url"]
        == "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=CLI1"
    )
    # Fashion item was beyond limit=2 so remains untouched
    assert json.loads(fashion_file.read_text(encoding="utf-8")) == fashion_data


def test_frontend_product_card_rendering_and_xss_escaping() -> None:
    app_js = ROOT / "frontend" / "js" / "app.js"
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(app_js))}, "utf8");
const sandbox = {{
  console,
  URL,
  document: {{
    addEventListener: () => {{}},
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    body: {{ classList: {{ toggle: () => {{}} }} }},
  }},
  window: {{}},
  location: {{ origin: "https://beauty-ai-analyze.onrender.com", search: "" }},
  localStorage: {{ getItem: () => null, setItem: () => {{}} }},
  analysisResult: {{ season_type: "spring_warm" }},
}};
vm.runInNewContext(code + "\\nglobalThis.__productCard = productCard;", sandbox);
const productCard = sandbox.__productCard;

const beautyWithImg = productCard({{
  brand: "롬앤",
  name: "더 쥬시 래스팅 틴트",
  price: 13000,
  category: "lip",
  reason: "봄 웜톤 추천",
  image_url: "https://image.oliveyoung.co.kr/item.jpg",
  buy_url: "https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=A1",
}}, "beauty", "lip");

const fashionPlaceholderXss = productCard({{
  brand: '무신사<script>alert(1)</script>',
  name: '크루넥 "티셔츠" <img src=x>',
  price: 19900,
  category: "상의",
  color_hex: "#FF8FAB",
  reason: "<b>깨끗한</b> 코랄",
  image_url: "",
  buy_url: "https://www.musinsa.com/products/12345",
}}, "fashion", "top");

console.log(JSON.stringify({{ beautyWithImg, fashionPlaceholderXss }}));
"""
    proc = subprocess.run(
        ["node", "-e", node_script],
        capture_output=True,
        text=True,
        check=True,
    )
    rendered = json.loads(proc.stdout)

    beauty_html = rendered["beautyWithImg"]
    assert 'referrerpolicy="no-referrer"' in beauty_html
    assert 'loading="lazy"' in beauty_html
    assert "https://image.oliveyoung.co.kr/item.jpg" in beauty_html
    assert "OLIVE YOUNG" in beauty_html
    assert "올리브영에서 구매 ↗" in beauty_html
    assert "utm_source=beautyai" in beauty_html
    assert "trackClick(" in beauty_html
    assert "onerror=" in beauty_html

    fashion_html = rendered["fashionPlaceholderXss"]
    assert "MUSINSA" in fashion_html
    assert "무신사에서 구매 ↗" in fashion_html
    assert "<svg" in fashion_html
    assert "product-placeholder-swatch" in fashion_html
    assert "product-placeholder-monogram" in fashion_html
    assert "<script>alert(1)</script>" not in fashion_html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in fashion_html
    assert "<img src=x>" not in fashion_html
    assert "<b>깨끗한</b>" not in fashion_html
