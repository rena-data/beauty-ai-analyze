"""Syntax, DOM behavior, and XSS tests for frontend/js/premium_result.js."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PREMIUM_JS = ROOT / "frontend" / "js" / "premium_result.js"


def _run_node(script: str) -> dict:
    proc = subprocess.run(
        ["node", "-e", script],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def test_premium_result_js_syntax() -> None:
    proc = subprocess.run(
        ["node", "--check", str(PREMIUM_JS)],
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stderr


def test_editorial_hero_chapters_pantone_and_story_rendering() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");

const storage = new Map();
const copied = [];
const sandbox = {{
  console,
  URL,
  setTimeout: (fn) => fn,
  window: {{}},
  navigator: {{
    clipboard: {{
      writeText: (txt) => {{
        copied.push(txt);
        return Promise.resolve();
      }},
    }},
  }},
  localStorage: {{
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
  }},
  document: {{
    createElement: (tag) => {{
      if (tag === "canvas") {{
        return {{
          width: 0,
          height: 0,
          getContext: () => ({{
            fillStyle: "",
            strokeStyle: "",
            lineWidth: 1,
            globalAlpha: 1,
            font: "",
            textAlign: "left",
            fillRect: () => {{}},
            strokeRect: () => {{}},
            beginPath: () => {{}},
            closePath: () => {{}},
            moveTo: () => {{}},
            lineTo: () => {{}},
            quadraticCurveTo: () => {{}},
            arc: () => {{}},
            fill: () => {{}},
            stroke: () => {{}},
            clip: () => {{}},
            save: () => {{}},
            restore: () => {{}},
            setLineDash: () => {{}},
            fillText: () => {{}},
            drawImage: () => {{}},
          }}),
          toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
        }};
      }}
      return {{
        download: "",
        href: "",
        clicked: false,
        click() {{ this.clicked = true; }},
      }};
    }},
  }},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);

const BP = sandbox.window.BeautyPremium;
const sampleResult = {{
  season_type: "spring_warm",
  season_detail: "봄 라이트 웜톤",
  confidence: 0.91,
  season_rates: {{ spring_warm: 92, summer_cool: 40, autumn_warm: 68, winter_cool: 25 }},
  one_line_conclusion: "맑고 따뜻한 코랄 피치 계열이 얼굴을 환하게 밝혀줍니다.",
  undertone: "옐로우 베이스 웜톤",
  undertone_reason: "피부 바탕에 따뜻한 황금빛이 감돕니다.",
  skin_description: "투명하고 밝은 아이보리 피부톤입니다.",
  analysis_reasoning: "명도가 높고 채도가 맑은 컬러에서 혈색이 살아납니다.",
  celebrity_reference: "아이유, 수지",
  best_colors: [
    {{ color: "코랄 피치", hex: "#ff8a7a", effect: "혈색이 화사해집니다" }},
    {{ color: "웜 아이보리", hex: "#f7efe1", effect: "피부가 맑아 보입니다" }},
    {{ color: "살몬 핑크", hex: "#f4978e", effect: "생기가 살아납니다" }},
    {{ color: "애프리콧", hex: "#f2b880", effect: "따뜻한 윤기를 더합니다" }},
  ],
  worst_colors: [
    {{ color: "블루 블랙", hex: "#1b2230", effect: "다소 무거워 보입니다" }},
    {{ color: "애쉬 그레이", hex: "#8b8e94", effect: "칙칙해 보입니다" }},
  ],
}};
const samplePhoto = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";

const heroHtml = BP.renderEditorialHero(sampleResult, samplePhoto);
const drapingHtml = BP.renderLivePhotoDraping(sampleResult, samplePhoto);
const chapterHtml = BP.renderChapterNav("palette");
const accordionHtml = BP.renderDetailAccordion(sampleResult);
const pantoneHtml = BP.renderPantonePaletteSection(sampleResult);
const storyPickerHtml = BP.renderStoryTemplatePicker(sampleResult, samplePhoto);
const storyEditorial = BP.renderStoryTemplateSvg("editorial", sampleResult, samplePhoto);
const storyPantone = BP.renderStoryTemplateSvg("pantone", sampleResult, samplePhoto);
const storyReceipt = BP.renderStoryTemplateSvg("receipt", sampleResult, samplePhoto);

(async () => {{
  const fakeBadge = {{ textContent: "COPY" }};
  const fakeEl = {{
    dataset: {{}},
    attrs: {{}},
    classes: new Set(),
    classList: {{
      add(c) {{ fakeEl.classes.add(c); }},
      remove(c) {{ fakeEl.classes.delete(c); }},
      contains(c) {{ return fakeEl.classes.has(c); }},
    }},
    setAttribute(k, v) {{ fakeEl.attrs[k] = v; }},
    getAttribute(k) {{ return fakeEl.attrs[k] || ""; }},
    removeAttribute(k) {{ delete fakeEl.attrs[k]; }},
    querySelector: () => fakeBadge,
  }};
  const copyRes = await BP.copyHexColor("#ff8a7a", fakeEl);
  const dlEditorial = await BP.downloadStoryTemplate("editorial", sampleResult, samplePhoto);
  const dlPantone = await BP.downloadStoryTemplate("pantone", sampleResult, samplePhoto);
  const dlReceipt = await BP.downloadStoryTemplate("receipt", sampleResult, samplePhoto);

  console.log(JSON.stringify({{
    chapters: BP.CHAPTERS,
    heroHtml,
    drapingHtml,
    chapterHtml,
    accordionHtml,
    pantoneHtml,
    storyPickerHtml,
    storyEditorial,
    storyPantone,
    storyReceipt,
    copyRes,
    copied,
    copyStatus: fakeEl.attrs["data-copy-status"],
    copyBadgeText: fakeBadge.textContent,
    dlEditorial,
    dlPantone,
    dlReceipt,
  }}));
}})();
"""
    out = _run_node(node_script)

    # 1. Editorial Magazine Hero
    hero = out["heroHtml"]
    assert "editorial-hero-arch" in hero
    assert "editorial-palette-ring" in hero
    assert "봄 라이트 웜톤" in hero
    assert "Match <strong>92%</strong>" in hero
    assert "확신도 91% · S등급" in hero
    assert "editorial-persona-line-1" in hero
    assert "editorial-persona-line-3" in hero
    assert "9:16 스토리 카드 저장" in hero

    # 2. Live Photo Draping HTML
    draping = out["drapingHtml"]
    assert "BEST vs WORST 비교" in draping
    assert "data-drape-stage" in draping
    assert "data-compare-best-stage" in draping
    assert "data-compare-worst-stage" in draping
    assert "#FF8A7A" in draping
    assert "#1B2230" in draping

    # 3. 4-Chapter Story Navigation + Accordion
    assert [c["id"] for c in out["chapters"]] == ["diagnosis", "palette", "shop", "match_share"]
    assert "01" in out["chapterHtml"]
    assert "진단 &amp; 드레이핑" in out["chapterHtml"]
    assert "팔레트 &amp; 스타일링" in out["chapterHtml"]
    assert "올리브영·무신사 룩북" in out["chapterHtml"]
    assert "옷 매칭 &amp; 스토리 공유" in out["chapterHtml"]
    assert 'data-chapter="palette" aria-selected="true"' in out["chapterHtml"]
    assert "언더톤 판정 근거" in out["accordionHtml"]
    assert "아이유, 수지" in out["accordionHtml"]

    # 4. Pantone Outfit Sets & 1-Click HEX Copy
    pantone = out["pantoneHtml"]
    assert "데일리 룩" in pantone
    assert "오피스/포멀" in pantone
    assert "데이트/포인트" in pantone
    assert "상의" in pantone and "하의" in pantone and "립" in pantone and "악세사리" in pantone
    assert out["copyRes"] == {"ok": True, "hex": "#FF8A7A"}
    assert out["copied"] == ["#FF8A7A"]
    assert out["copyStatus"] == "복사됨"
    assert out["copyBadgeText"] == "복사됨"

    # 6. 3 Story Templates & 1080x1920 Canvas Download
    picker = out["storyPickerHtml"]
    assert "매거진 화보형" in picker
    assert "팬톤 컬러칩형" in picker
    assert "미니멀 영수증형" in picker
    assert 'viewBox="0 0 360 640"' in out["storyEditorial"]
    assert "PANTONE" in out["storyPantone"]
    assert "COLOR RECEIPT #2026" in out["storyReceipt"]
    for dl, expected_id in [
        (out["dlEditorial"], "editorial"),
        (out["dlPantone"], "pantone"),
        (out["dlReceipt"], "receipt"),
    ]:
        assert dl["ok"] is True
        assert dl["templateId"] == expected_id
        assert dl["width"] == 1080
        assert dl["height"] == 1920
        assert dl["filename"] == f"beauty_ai_story_{expected_id}_spring_warm.png"


def test_lookbook_shop_filtering_and_wishlist_persistence() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");

const storage = new Map();
const sandbox = {{
  console,
  URL,
  window: {{}},
  localStorage: {{
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
  }},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);
const BP = sandbox.window.BeautyPremium;

const products = {{
  beauty: {{
    lip: [{{ id: "lip-1", brand: "롬앤", name: "쥬시 래스팅 틴트", price: 13000, reason: "맑은 코랄", buy_url: "https://www.oliveyoung.co.kr/store/goods/1" }}],
    eye: [{{ id: "eye-1", brand: "클리오", name: "프로 아이 팔레트", price: 32000, reason: "피치 음영", buy_url: "https://www.oliveyoung.co.kr/store/goods/2" }}],
  }},
  fashion: {{
    outer: [{{ id: "outer-1", brand: "COS", name: "울 블렌드 코트", price: 189000, color_hex: "#d6a87c", reason: "따뜻한 카멜", buy_url: "https://www.musinsa.com/products/99" }}],
  }},
}};

const html = BP.renderLookbookShop(products, {{ season_type: "spring_warm", season_detail: "봄 웜톤" }});

// Test wishlist persistence directly
const t1 = BP.toggleWishlist("lip-1");
const savedAfterAdd = JSON.parse(storage.get("beauty_ai_wishlist_v1"));
const t2 = BP.toggleWishlist("outer-1");
const t3 = BP.toggleWishlist("lip-1");
const savedAfterRemove = JSON.parse(storage.get("beauty_ai_wishlist_v1"));

// Build minimal fake DOM container to verify initLookbookFilters behavior
function makeEl(dataset, classes) {{
  const cls = new Set(classes || []);
  const attrs = {{}};
  const listeners = {{}};
  return {{
    dataset: Object.assign({{}}, dataset || {{}}),
    textContent: "",
    classList: {{
      toggle(c, force) {{
        if (force === undefined) {{
          if (cls.has(c)) cls.delete(c); else cls.add(c);
        }} else if (force) cls.add(c); else cls.delete(c);
      }},
      contains(c) {{ return cls.has(c); }},
    }},
    setAttribute(k, v) {{ attrs[k] = v; }},
    getAttribute(k) {{ return attrs[k]; }},
    addEventListener(ev, fn) {{ (listeners[ev] = listeners[ev] || []).push(fn); }},
    click() {{ (listeners.click || []).forEach((fn) => fn({{ target: this }})); }},
  }};
}}

const cardLip = makeEl({{ itemId: "lip-1", category: "lip", priceBucket: "under20k", wishlisted: "false" }}, ["lookbook-card"]);
const cardEye = makeEl({{ itemId: "eye-1", category: "eye", priceBucket: "20k_50k", wishlisted: "false" }}, ["lookbook-card"]);
const cardOuter = makeEl({{ itemId: "outer-1", category: "outer", priceBucket: "over50k", wishlisted: "true" }}, ["lookbook-card"]);
const cards = [cardLip, cardEye, cardOuter];

const btnAll = makeEl({{ filterCategory: "all" }});
const btnLip = makeEl({{ filterCategory: "lip" }});
const btnPriceAll = makeEl({{ filterPrice: "all" }});
const btnPriceOver50k = makeEl({{ filterPrice: "over50k" }});
const btnWish = makeEl({{}});
const wishCount = makeEl({{}});
const emptyEl = makeEl({{}}, ["hidden"]);

const container = {{
  addEventListener: () => {{}},
  contains: () => true,
  querySelector(sel) {{
    if (sel === ".lookbook-shop") return null;
    if (sel === "[data-filter-wishlist]") return btnWish;
    if (sel === "[data-wishlist-count]") return wishCount;
    if (sel === "[data-lookbook-empty]") return emptyEl;
    return null;
  }},
  querySelectorAll(sel) {{
    if (sel === "[data-filter-category]") return [btnAll, btnLip];
    if (sel === "[data-filter-price]") return [btnPriceAll, btnPriceOver50k];
    if (sel === ".lookbook-card") return cards;
    return [];
  }},
}};

BP.initLookbookFilters(container);
const initialVisible = cards.filter((c) => !c.classList.contains("hidden")).map((c) => c.dataset.itemId);

btnLip.click();
const lipOnlyVisible = cards.filter((c) => !c.classList.contains("hidden")).map((c) => c.dataset.itemId);

btnAll.click();
btnPriceOver50k.click();
const over50kVisible = cards.filter((c) => !c.classList.contains("hidden")).map((c) => c.dataset.itemId);

btnPriceAll.click();
btnWish.click();
const wishlistOnlyVisible = cards.filter((c) => !c.classList.contains("hidden")).map((c) => c.dataset.itemId);

console.log(JSON.stringify({{
  html,
  t1,
  t2,
  t3,
  savedAfterAdd,
  savedAfterRemove,
  initialVisible,
  lipOnlyVisible,
  over50kVisible,
  wishlistOnlyVisible,
  wishCountText: wishCount.textContent,
}}));
"""
    out = _run_node(node_script)

    html = out["html"]
    for label in ["전체", "립", "아이", "치크", "베이스", "상의", "하의", "아우터", "~2만원", "2~5만원", "5만원+", "❤️ 찜한 상품만"]:
        assert label in html
    assert "OLIVE YOUNG" in html
    assert "MUSINSA" in html
    assert "utm_source=beautyai" in html

    assert out["t1"]["wishlisted"] is True
    assert out["savedAfterAdd"] == ["lip-1"]
    assert out["t2"]["wishlisted"] is True
    assert out["t3"]["wishlisted"] is False
    assert out["savedAfterRemove"] == ["outer-1"]

    assert out["initialVisible"] == ["lip-1", "eye-1", "outer-1"]
    assert out["lipOnlyVisible"] == ["lip-1"]
    assert out["over50kVisible"] == ["outer-1"]
    assert out["wishlistOnlyVisible"] == ["outer-1"]
    assert out["wishCountText"] == "1"


def test_live_draping_interactive_state_transitions() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");

const sandbox = {{ console, URL, window: {{}} }};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);
const BP = sandbox.window.BeautyPremium;

function makeNode(dataset) {{
  const cls = new Set();
  const attrs = {{}};
  const listeners = {{}};
  return {{
    dataset: Object.assign({{}}, dataset || {{}}),
    style: {{ background: "", setProperty(k, v) {{ this[k] = v; }} }},
    textContent: "",
    classList: {{
      toggle(c, force) {{
        if (force === undefined) {{
          if (cls.has(c)) cls.delete(c); else cls.add(c);
        }} else if (force) cls.add(c); else cls.delete(c);
      }},
      contains(c) {{ return cls.has(c); }},
    }},
    setAttribute(k, v) {{ attrs[k] = v; }},
    getAttribute(k) {{ return attrs[k]; }},
    addEventListener(ev, fn) {{ (listeners[ev] = listeners[ev] || []).push(fn); }},
    click() {{ (listeners.click || []).forEach((fn) => fn({{ target: this }})); }},
  }};
}}

const stage = makeNode({{}});
const badge = makeNode({{}});
const nameDisp = makeNode({{}});
const hexDisp = makeNode({{}});
const effectDisp = makeNode({{}});
const singlePanel = makeNode({{}});
const comparePanel = makeNode({{}});
comparePanel.classList.toggle("hidden", true);
const bestStage = makeNode({{}});
const worstStage = makeNode({{}});
const bestName = makeNode({{}});
const worstName = makeNode({{}});

const sw1 = makeNode({{ drapeHex: "#FF8A7A", drapeName: "코랄 피치", drapeType: "best", drapeEffect: "화사함" }});
const sw2 = makeNode({{ drapeHex: "#1B2230", drapeName: "블루 블랙", drapeType: "worst", drapeEffect: "무거움" }});
const modeSingle = makeNode({{ drapingModeBtn: "single" }});
const modeCompare = makeNode({{ drapingModeBtn: "compare" }});

const root = makeNode({{ drapingMode: "single" }});
root.querySelector = (sel) => ({{
  '[data-draping-panel="single"]': singlePanel,
  '[data-draping-panel="compare"]': comparePanel,
  "[data-drape-stage]": stage,
  "[data-drape-badge]": badge,
  "[data-drape-name-display]": nameDisp,
  "[data-drape-hex-display]": hexDisp,
  "[data-drape-effect-display]": effectDisp,
  "[data-compare-best-stage]": bestStage,
  "[data-compare-worst-stage]": worstStage,
  "[data-compare-best-name]": bestName,
  "[data-compare-worst-name]": worstName,
}}[sel] || null);
root.querySelectorAll = (sel) => ({{
  ".draping-swatch-btn": [sw1, sw2],
  "[data-draping-mode-btn]": [modeSingle, modeCompare],
}}[sel] || []);

BP.initLiveDraping(root, {{}}, "");
sw2.click();
modeCompare.click();
sw1.click();

console.log(JSON.stringify({{
  mode: root.dataset.drapingMode,
  singleHidden: singlePanel.classList.contains("hidden"),
  compareHidden: comparePanel.classList.contains("hidden"),
  stageBg: stage.style.background,
  badgeText: badge.textContent,
  bestStageBg: bestStage.style.background,
  worstStageBg: worstStage.style.background,
  bestName: bestName.textContent,
  worstName: worstName.textContent,
}}));
"""
    out = _run_node(node_script)
    assert out["mode"] == "compare"
    assert out["singleHidden"] is True
    assert out["compareHidden"] is False
    assert out["stageBg"] == "#FF8A7A"
    assert out["badgeText"] == "BEST"
    assert out["bestStageBg"] == "#FF8A7A"
    assert out["worstStageBg"] == "#1B2230"
    assert out["bestName"] == "코랄 피치"
    assert out["worstName"] == "블루 블랙"


def test_xss_escaping_across_all_renderers() -> None:
    node_script = f"""
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync({json.dumps(str(PREMIUM_JS))}, "utf8");

const sandbox = {{
  console,
  URL,
  window: {{}},
  localStorage: {{ getItem: () => null, setItem: () => {{}} }},
}};
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);
const BP = sandbox.window.BeautyPremium;

const xssResult = {{
  season_type: "summer_cool",
  season_detail: '<script>alert("season")</script>',
  confidence: 0.85,
  one_line_conclusion: '<img src=x onerror=alert(1)>',
  undertone: '<b>쿨톤</b>',
  undertone_reason: '<svg onload=alert(2)>',
  celebrity_reference: '" onclick="alert(3)',
  best_colors: [
    {{ color: '<script>x</script>', hex: 'red;background:url(javascript:alert(1))', effect: '<em>bad</em>' }},
  ],
  worst_colors: [
    {{ color: '<iframe src=x>', hex: 'not-a-hex', effect: '<script>y</script>' }},
  ],
}};

const xssProducts = {{
  beauty: {{
    lip: [{{
      brand: '<script>brand</script>',
      name: '립" onerror="alert(9)',
      price: 15000,
      reason: '<img src=x onerror=alert(8)>',
      image_url: 'javascript:alert(7)',
      buy_url: 'javascript:alert(6)',
    }}],
  }},
}};

const outputs = [
  BP.renderEditorialHero(xssResult, 'javascript:alert(0)'),
  BP.renderLivePhotoDraping(xssResult, 'javascript:alert(0)'),
  BP.renderDetailAccordion(xssResult),
  BP.renderPantonePaletteSection(xssResult),
  BP.renderLookbookShop(xssProducts, xssResult),
  BP.renderStoryTemplateSvg("editorial", xssResult, 'javascript:alert(0)'),
  BP.renderStoryTemplateSvg("pantone", xssResult, 'javascript:alert(0)'),
  BP.renderStoryTemplateSvg("receipt", xssResult, 'javascript:alert(0)'),
];

console.log(JSON.stringify({{ combined: outputs.join("\\n") }}));
"""
    combined = _run_node(node_script)["combined"]
    assert "<script>" not in combined
    assert "<iframe" not in combined
    assert "<svg onload=" not in combined
    assert "javascript:alert" not in combined
    assert "<img src=x onerror=" not in combined
    assert "&lt;script&gt;" in combined
