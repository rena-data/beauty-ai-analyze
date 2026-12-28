"""Tests for CTR reranker, My Wardrobe module, and B2B Embed Widget."""

from __future__ import annotations

import copy
import json
import subprocess
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import _click_count_cache, app
from utils.ctr_reranker import (
    DEFAULT_PRIOR_RATE,
    ClickCountCache,
    aggregate_click_counts,
    attach_stable_product_ids,
    make_product_key,
    make_stable_product_id,
    rerank_products_by_ctr,
)

ROOT = Path(__file__).resolve().parent.parent
WARDROBE_JS = ROOT / "frontend" / "js" / "wardrobe.js"
EMBED_WIDGET_JS = ROOT / "frontend" / "js" / "embed_widget.js"
APP_JS = ROOT / "frontend" / "js" / "app.js"
PREMIUM_JS = ROOT / "frontend" / "js" / "premium_result.js"

client = TestClient(app)


def _run_node(script: str) -> dict:
    proc = subprocess.run(
        ["node", "-e", script],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


# ─── 1. CTR Re-ranker Unit Tests ──────────────────────────────────────────────


def test_ctr_reranker_promotes_high_clicked_and_flags_trending() -> None:
    catalog = {
        "lip": [
            {"brand": "롬앤", "name": "피치피치미", "price": 13000},
            {"brand": "페리페라", "name": "저쩔복숭아", "price": 11000},
            {"brand": "힌스", "name": "코랄크러시", "price": 18000},
        ],
        "eye": [
            {"brand": "웨이크메이크", "name": "바닐라블러링", "price": 34000},
        ],
    }
    original_snapshot = copy.deepcopy(catalog)

    clicks = {
        make_product_key("힌스", "코랄크러시"): 12,
        make_product_key("페리페라", "저쩔복숭아"): 3,
    }
    reranked = rerank_products_by_ctr(catalog, clicks, "spring_warm")

    # Immutability check
    assert catalog == original_snapshot
    assert "ctr_score" not in catalog["lip"][0]
    assert "is_trending" not in catalog["lip"][0]

    # Ordering check
    lip_names = [item["name"] for item in reranked["lip"]]
    assert lip_names == ["코랄크러시", "저쩔복숭아", "피치피치미"]

    # Score & trending flag check
    assert reranked["lip"][0]["is_trending"] is True
    assert reranked["lip"][1]["is_trending"] is True
    assert reranked["lip"][2]["is_trending"] is False
    assert reranked["lip"][0]["ctr_score"] > reranked["lip"][1]["ctr_score"]
    assert reranked["lip"][1]["ctr_score"] > reranked["lip"][2]["ctr_score"]

    # Zero-click category preserves prior baseline and is_trending=False
    assert reranked["eye"][0]["ctr_score"] == DEFAULT_PRIOR_RATE
    assert reranked["eye"][0]["is_trending"] is False


def test_ctr_reranker_empty_clicks_preserves_order() -> None:
    catalog = {
        "top": [
            {"brand": "무신사 스탠다드", "name": "크림 니트"},
            {"brand": "마뗑킴", "name": "아이보리 가디건"},
        ]
    }
    reranked = rerank_products_by_ctr(catalog, {}, "spring_warm")
    assert [i["name"] for i in reranked["top"]] == ["크림 니트", "아이보리 가디건"]
    assert all(i["ctr_score"] == DEFAULT_PRIOR_RATE for i in reranked["top"])
    assert all(i["is_trending"] is False for i in reranked["top"])


def test_aggregate_click_counts_filters_by_season() -> None:
    rows = [
        {"season_type": "spring_warm", "product_brand": "롬앤", "product_name": "피치피치미"},
        {"season_type": "spring_warm", "product_brand": " 롬앤 ", "product_name": "피치피치미"},
        {"season_type": "winter_cool", "product_brand": "롬앤", "product_name": "피치피치미"},
    ]
    spring_counts = aggregate_click_counts(rows, season_type="spring_warm")
    assert spring_counts[make_product_key("롬앤", "피치피치미")] == 2


# ─── 2. API Endpoints: /api/products & /api/widget/config ─────────────────────


def test_api_products_offline_attaches_ctr_metadata() -> None:
    with patch("backend.main.supabase_is_configured", return_value=False):
        resp = client.get("/api/products/spring_warm")
    assert resp.status_code == 200
    body = resp.json()
    assert "beauty" in body and "fashion" in body
    lip_items = body["beauty"]["lip"]
    assert len(lip_items) > 0
    for item in lip_items:
        assert "ctr_score" in item
        assert item["is_trending"] is False


def test_api_products_online_reranks_with_supabase_clicks() -> None:
    _click_count_cache.clear()
    # Load the last lip product in spring_warm and simulate high clicks on it
    with open(ROOT / "data" / "beauty_products.json", encoding="utf-8") as f:
        beauty_data = json.load(f)
    target_item = beauty_data["spring_warm"]["lip"][-1]
    mock_clicks = [
        {
            "season_type": "spring_warm",
            "product_brand": target_item["brand"],
            "product_name": target_item["name"],
            "product_category": "lip",
        }
        for _ in range(8)
    ]

    with (
        patch("backend.main.supabase_is_configured", return_value=True),
        patch("backend.main.get_recent_product_clicks", return_value=mock_clicks),
    ):
        resp = client.get("/api/products/spring_warm")

    assert resp.status_code == 200
    lip_items = resp.json()["beauty"]["lip"]
    assert lip_items[0]["name"] == target_item["name"]
    assert lip_items[0]["is_trending"] is True
    assert lip_items[0]["ctr_score"] > lip_items[-1]["ctr_score"]


def test_stable_product_ids_survive_ctr_rerank_and_legacy_wishlist_compat() -> None:
    """P2 Fix 1: Product IDs must be deterministic and unchanged when CTR reorders items."""
    _click_count_cache.clear()
    with patch("backend.main.supabase_is_configured", return_value=False):
        offline_resp = client.get("/api/products/spring_warm")
    assert offline_resp.status_code == 200
    offline_lips = offline_resp.json()["beauty"]["lip"]
    target_item = offline_lips[-1]
    expected_id = make_stable_product_id(
        "spring_warm", "beauty", "lip", target_item["brand"], target_item["name"]
    )
    assert target_item["id"] == expected_id

    mock_clicks = [
        {
            "season_type": "spring_warm",
            "product_brand": target_item["brand"],
            "product_name": target_item["name"],
            "product_category": "lip",
        }
        for _ in range(6)
    ]
    _click_count_cache.clear()
    with (
        patch("backend.main.supabase_is_configured", return_value=True),
        patch("backend.main.get_recent_product_clicks", return_value=mock_clicks),
    ):
        online_resp = client.get("/api/products/spring_warm")

    online_lips = online_resp.json()["beauty"]["lip"]
    assert online_lips[0]["name"] == target_item["name"]
    assert online_lips[0]["id"] == expected_id

    # Verify attach_stable_product_ids is non-mutating
    sample = {"lip": [{"brand": "힌스", "name": "코랄크러시"}]}
    tagged = attach_stable_product_ids(sample, season_type="spring_warm", product_type="beauty")
    assert "id" not in sample["lip"][0]
    assert tagged["lip"][0]["id"] == make_stable_product_id(
        "spring_warm", "beauty", "lip", "힌스", "코랄크러시"
    )

    # Verify premium_result.js uses stable item.id and supports legacy index-suffixed wishlist entries
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");
const storage = new Map();
storage.set("beauty_ai_wishlist_v1", JSON.stringify(["beauty::lip::힌스::코랄크러시::4"]));
const sandbox = {{
  console,
  window: {{}},
  localStorage: {{
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
  }},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);
const BP = sandbox.window.BeautyPremium;
const html = BP.renderLookbookShop(
  {{
    beauty: {{
      lip: [
        {{ id: "spring_warm::beauty::lip::힌스::코랄크러시", brand: "힌스", name: "코랄크러시", price: 18000 }},
        {{ brand: "롬앤", name: "피치피치미", price: 13000 }},
      ],
    }},
    fashion: {{}},
  }},
  {{ season_type: "spring_warm", season_detail: "봄 웜톤" }}
);
console.log(JSON.stringify({{
  hasStableId: html.includes('data-item-id="spring_warm::beauty::lip::힌스::코랄크러시"'),
  hasIndexFreeFallbackId: html.includes('data-item-id="beauty::lip::롬앤::피치피치미"'),
  legacyWishlistStillLiked: html.includes('data-item-id="spring_warm::beauty::lip::힌스::코랄크러시"') && html.includes('data-wishlisted="true"'),
}}));
"""
    res = _run_node(node_script)
    assert res["hasStableId"] is True
    assert res["hasIndexFreeFallbackId"] is True
    assert res["legacyWishlistStillLiked"] is True


def test_click_counts_ttl_cache_avoids_per_request_supabase_fetch() -> None:
    """P2 Fix 2: /api/products should serve cached click aggregates within TTL."""
    _click_count_cache.clear()
    mock_clicks = [
        {
            "season_type": "spring_warm",
            "product_brand": "힌스",
            "product_name": "로 글로우 젤 틴트 #코랄크러시",
            "product_category": "lip",
        }
        for _ in range(5)
    ]

    with (
        patch("backend.main.supabase_is_configured", return_value=True),
        patch("backend.main.get_recent_product_clicks", return_value=mock_clicks) as mock_fetch,
    ):
        r1 = client.get("/api/products/spring_warm")
        r2 = client.get("/api/products/spring_warm")
        r3 = client.get("/api/products/autumn_warm")

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 200
    assert mock_fetch.call_count == 1

    # Also verify ClickCountCache expires when TTL elapses
    short_cache = ClickCountCache(ttl_seconds=0.0)
    short_cache.set("spring_warm", {"a::b": 3})
    assert short_cache.get("spring_warm") is None


def test_api_widget_config_returns_palettes_and_metadata() -> None:
    resp = client.get("/api/widget/config")
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "*"
    data = resp.json()
    assert data["version"] == "1.0"
    assert data["widget_script_url"] == "/static/js/embed_widget.js"
    assert "이 상품 나랑 어울릴까?" in data["default_cta"]
    assert "embed_widget.js" in data["embed_snippet"]
    for season in ("spring_warm", "summer_cool", "autumn_warm", "winter_cool"):
        assert season in data["seasons"]
        assert len(data["seasons"][season]["best"]) >= 4
        assert len(data["seasons"][season]["worst"]) >= 2


# ─── 3. Frontend JS Syntax Checks ─────────────────────────────────────────────


def test_frontend_js_syntax_checks() -> None:
    for js_file in (WARDROBE_JS, EMBED_WIDGET_JS, APP_JS, PREMIUM_JS):
        proc = subprocess.run(
            ["node", "--check", str(js_file)],
            capture_output=True,
            text=True,
        )
        assert proc.returncode == 0, f"{js_file.name}: {proc.stderr}"


# ─── 4. Wardrobe Module Behavior & XSS Tests (Node VM) ────────────────────────


def test_wardrobe_js_persistence_gaps_backup_and_xss() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(WARDROBE_JS))}, "utf8");

const storage = new Map();
const sandbox = {{
  console,
  window: {{}},
  localStorage: {{
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  }},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);

const BW = sandbox.window.BeautyWardrobe;
const diag = BW.saveDiagnosis({{
  season_type: "spring_warm",
  season_detail: "봄 라이트 <script>alert(1)</script>",
  confidence: 0.92,
  best_colors: [{{ color: "코랄", hex: "#E8836B" }}],
  one_line_conclusion: "화사한 코랄 톤",
}});

const addLip = BW.addItem({{
  category: "lip",
  brand: "롬앤",
  name: "피치피치미 <img src=x onerror=alert(1)>",
  color_hex: "#E8836B",
  season_type: "spring_warm",
}});
const addTop = BW.addItem({{
  category: "top",
  brand: "무신사 스탠다드",
  name: "크림 니트",
  color_hex: "#F5EDDA",
  season_type: "spring_warm",
}});
const badCat = BW.addItem({{ category: "invalid_cat", name: "테스트" }});

const gapsBefore = BW.analyzeGaps("spring_warm");
const exported = BW.exportJson();
const htmlOut = BW.renderWardrobePanel({{
  season_type: "spring_warm",
  season_detail: "봄 웜톤",
  best_colors: [{{ color: "코랄", hex: "#E8836B" }}],
}});

BW.clearAll();
const countAfterClear = BW.getItems().length;
const importBad = BW.importJson("not valid json");
const importOk = BW.importJson(exported);
const countAfterImport = BW.getItems().length;
const removed = BW.removeItem(addTop.item.id);
const countAfterRemove = BW.getItems().length;

console.log(JSON.stringify({{
  storageKeyPresent: storage.has("beauty_ai_wardrobe_v1"),
  diagSaved: Boolean(diag && diag.ok && diag.entry && diag.entry.season_type === "spring_warm"),
  addLipOk: addLip.ok,
  addTopOk: addTop.ok,
  badCatRejected: !badCat.ok,
  coveredCount: gapsBefore.covered_count,
  missingCount: gapsBefore.missing_categories.length,
  missingKeys: gapsBefore.missing_categories.map((m) => m.category),
  hasJumpBtnForCheek: htmlOut.includes('data-wardrobe-jump-shop="cheek"'),
  xssScriptBlocked: !htmlOut.includes("<script>") && !htmlOut.includes("<img src=x"),
  countAfterClear,
  importBadRejected: !importBad.ok,
  importOk: importOk.ok,
  countAfterImport,
  removed: Boolean(removed && removed.ok),
  countAfterRemove,
}}));
"""
    res = _run_node(node_script)
    assert res["storageKeyPresent"] is True
    assert res["diagSaved"] is True
    assert res["addLipOk"] is True
    assert res["addTopOk"] is True
    assert res["badCatRejected"] is True
    assert res["coveredCount"] == 2
    assert res["missingCount"] == 5
    assert "cheek" in res["missingKeys"]
    assert "lip" not in res["missingKeys"]
    assert res["hasJumpBtnForCheek"] is True
    assert res["xssScriptBlocked"] is True
    assert res["countAfterClear"] == 0
    assert res["importBadRejected"] is True
    assert res["importOk"] is True
    assert res["countAfterImport"] == 2
    assert res["removed"] is True
    assert res["countAfterRemove"] == 1


def test_wardrobe_js_reports_storage_persistence_failures() -> None:
    """P2 Fix 3: Storage quota/unavailable errors must return ok: false with actionable message."""
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(WARDROBE_JS))}, "utf8");

// Case A: localStorage.setItem throws QuotaExceededError
const throwingSandbox = {{
  console,
  window: {{}},
  localStorage: {{
    getItem: () => null,
    setItem: () => {{ throw new Error("QuotaExceededError"); }},
  }},
}};
throwingSandbox.globalThis = throwingSandbox;
vm.runInNewContext(code, throwingSandbox);
const BW1 = throwingSandbox.window.BeautyWardrobe;

const addRes = BW1.addItem({{ category: "lip", brand: "롬앤", name: "피치피치미" }});
const diagRes = BW1.saveDiagnosis({{ season_type: "spring_warm", season_detail: "봄 웜톤" }});
const importRes = BW1.importJson(JSON.stringify({{ items: [{{ category: "lip", name: "틴트" }}], history: [] }}));

// Case B: localStorage unavailable
const noStorageSandbox = {{
  console,
  window: {{}},
}};
noStorageSandbox.globalThis = noStorageSandbox;
vm.runInNewContext(code, noStorageSandbox);
const BW2 = noStorageSandbox.window.BeautyWardrobe;
const noStoreRes = BW2.addItem({{ category: "top", brand: "무신사", name: "크림 니트" }});

console.log(JSON.stringify({{
  addFailed: addRes.ok === false && Boolean(addRes.error),
  diagFailed: diagRes.ok === false && Boolean(diagRes.error),
  importFailed: importRes.ok === false && Boolean(importRes.error),
  noStoreFailed: noStoreRes.ok === false && Boolean(noStoreRes.error),
}}));
"""
    res = _run_node(node_script)
    assert res["addFailed"] is True
    assert res["diagFailed"] is True
    assert res["importFailed"] is True
    assert res["noStoreFailed"] is True


# ─── 5. B2B Embed Widget Behavior & XSS Tests (Node VM) ───────────────────────


def test_embed_widget_js_matching_and_xss_safety() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(EMBED_WIDGET_JS))}, "utf8");

const sandbox = {{
  console,
  window: {{}},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);

const W = sandbox.window.BeautyAIWidget;
const exact = W.evaluateMatch("spring_warm", "spring_warm");
const sameTone = W.evaluateMatch("spring_warm", "autumn_warm");
const oppositeTone = W.evaluateMatch("spring_warm", "winter_cool");

const badgeHtml = W.renderBadgeHtml({{
  season: "spring_warm",
  product: "코랄 립 <script>alert(1)</script>",
  cta: "이 상품 나랑 어울릴까?",
}});
const modalHtml = W.renderModalHtml({{
  season: "spring_warm",
  product: '코랄 립 "><img src=x onerror=alert(1)>',
  analyzeUrl: "javascript:alert(1)",
}}, "winter_cool");

console.log(JSON.stringify({{
  exactScore: exact.score,
  exactGrade: exact.grade,
  sameToneScore: sameTone.score,
  sameToneGrade: sameTone.grade,
  oppositeScore: oppositeTone.score,
  oppositeGrade: oppositeTone.grade,
  badgeHasCta: badgeHtml.includes("이 상품 나랑 어울릴까?"),
  badgeEscapesXss: !badgeHtml.includes("<script>"),
  modalEscapesXss: !modalHtml.includes("<img src=x"),
  modalBlocksJavascriptUrl: !modalHtml.includes("javascript:alert"),
  modalHasFallbackHttps: modalHtml.includes("https://beauty-ai-analyze.onrender.com/"),
}}));
"""
    res = _run_node(node_script)
    assert res["exactScore"] > res["sameToneScore"] > res["oppositeScore"]
    assert res["exactGrade"] == "BEST"
    assert res["sameToneGrade"] == "GOOD"
    assert res["oppositeGrade"] == "CAUTION"
    assert res["badgeHasCta"] is True
    assert res["badgeEscapesXss"] is True
    assert res["modalEscapesXss"] is True
    assert res["modalBlocksJavascriptUrl"] is True
    assert res["modalHasFallbackHttps"] is True
