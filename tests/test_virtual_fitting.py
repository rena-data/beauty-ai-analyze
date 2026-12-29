"""Tests for 1-Click 3D Preset Body Mannequin Virtual Fitting & Korean Skeletal Guide."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

import backend.main as main_mod
from utils.virtual_fitting import (
    PRESET_BODY_MODELS,
    PRESET_BY_ID,
    SKELETAL_TYPE_GUIDE,
    evaluate_virtual_fitting,
    get_presets_payload,
    normalize_hex_color,
    recommend_body_preset,
    run_virtual_tryon,
)

ROOT = Path(__file__).resolve().parent.parent
VF_JS = ROOT / "frontend" / "js" / "virtual_fitting.js"
INDEX_HTML = ROOT / "frontend" / "index.html"
PREMIUM_JS = ROOT / "frontend" / "js" / "premium_result.js"

client = TestClient(main_mod.app)


@pytest.fixture(autouse=True)
def _reset_rate_limiter() -> None:
    main_mod._limiter._buckets.clear()


def _run_node(script: str) -> dict:
    proc = subprocess.run(
        ["node", "-e", script],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


# ─── 1. 7 Preset Body Models & Korean Skeletal Metadata ───────────────────────


def test_presets_count_and_expected_ids() -> None:
    expected_ids = {
        "f_wave_petite",
        "f_straight_std",
        "f_wave_curve",
        "f_natural_tall",
        "m_wave_slim",
        "m_straight_std",
        "m_natural_athletic",
    }
    assert len(PRESET_BODY_MODELS) == 7
    assert set(PRESET_BY_ID.keys()) == expected_ids

    payload = get_presets_payload()
    assert payload["counts"] == {"total": 7, "female": 4, "male": 3}
    assert set(payload["skeletal_guide"].keys()) == {"스트레이트", "웨이브", "내추럴"}


@pytest.mark.parametrize("preset", PRESET_BODY_MODELS, ids=lambda p: p["id"])
def test_each_preset_has_rich_korean_skeletal_metadata(preset: dict) -> None:
    assert preset["skeletal_type"] in SKELETAL_TYPE_GUIDE
    assert preset["gender"] in ("female", "male")
    assert preset["summary"]
    assert preset["height_range"]
    assert preset["weight_range"]
    assert preset["base_size"] in ("XS", "S", "M", "L", "XL", "XXL")

    cues = preset["body_cues"]
    assert {"shoulder_line", "waist_position", "lower_body_ratio"} <= set(cues.keys())
    assert len(preset["best_necklines"]) >= 2
    assert len(preset["best_fabrics"]) >= 3
    assert len(preset["avoid_silhouettes"]) >= 2
    assert "proportions" in preset


# ─── 2. 3-Question 10-Second Quick Skeletal Quiz ──────────────────────────────


def test_quick_diagnose_female_wave_petite() -> None:
    res = recommend_body_preset(
        shoulder="narrow_sloped",
        waist="low_defined",
        bone_structure="delicate_small",
        gender="female",
        height_cm=157,
        weight_kg=46,
    )
    assert res["skeletal_type"] == "웨이브"
    assert res["recommended_preset_id"] == "f_wave_petite"
    assert 60 <= res["confidence"] <= 98
    assert len(res["matched_cues"]) == 3


def test_quick_diagnose_female_wave_curve() -> None:
    res = recommend_body_preset(
        shoulder="narrow_sloped",
        waist="low_defined",
        bone_structure="delicate_small",
        gender="female",
        height_cm=163,
        weight_kg=57,
    )
    assert res["skeletal_type"] == "웨이브"
    assert res["recommended_preset_id"] == "f_wave_curve"


def test_quick_diagnose_female_straight() -> None:
    res = recommend_body_preset(
        shoulder="balanced_thick",
        waist="high_short",
        bone_structure="moderate_firm",
        gender="female",
        height_cm=164,
    )
    assert res["skeletal_type"] == "스트레이트"
    assert res["recommended_preset_id"] == "f_straight_std"


def test_quick_diagnose_female_natural() -> None:
    res = recommend_body_preset(
        shoulder="wide_bony",
        waist="straight_long",
        bone_structure="prominent_frame",
        gender="female",
        height_cm=173,
    )
    assert res["skeletal_type"] == "내추럴"
    assert res["recommended_preset_id"] == "f_natural_tall"


@pytest.mark.parametrize(
    ("shoulder", "waist", "bone", "expected_type", "expected_id"),
    [
        ("narrow_sloped", "low_defined", "delicate_small", "웨이브", "m_wave_slim"),
        ("balanced_thick", "high_short", "moderate_firm", "스트레이트", "m_straight_std"),
        ("wide_bony", "straight_long", "prominent_frame", "내추럴", "m_natural_athletic"),
    ],
)
def test_quick_diagnose_male_all_three_types(
    shoulder: str,
    waist: str,
    bone: str,
    expected_type: str,
    expected_id: str,
) -> None:
    res = recommend_body_preset(
        shoulder=shoulder,
        waist=waist,
        bone_structure=bone,
        gender="male",
    )
    assert res["skeletal_type"] == expected_type
    assert res["recommended_preset_id"] == expected_id


def test_quick_diagnose_rejects_invalid_inputs() -> None:
    with pytest.raises(ValueError, match="성별"):
        recommend_body_preset(
            shoulder="narrow_sloped",
            waist="low_defined",
            bone_structure="delicate_small",
            gender="other",
        )
    with pytest.raises(ValueError, match="어깨"):
        recommend_body_preset(
            shoulder="unknown",
            waist="low_defined",
            bone_structure="delicate_small",
            gender="female",
        )


# ─── 3. 2-Axis Color + Skeletal Fit Scoring & Size Recommendation ─────────────


def test_normalize_hex_color() -> None:
    assert normalize_hex_color("e8836b") == "#E8836B"
    assert normalize_hex_color("#a1b2c3") == "#A1B2C3"
    with pytest.raises(ValueError):
        normalize_hex_color("#12345")


def test_evaluate_straight_best_vs_worst_fit() -> None:
    best = evaluate_virtual_fitting(
        preset_id="f_straight_std",
        season="spring_warm",
        garment_category="top",
        garment_color_hex="#E8836B",  # Spring Warm best coral
        fit_style="regular",
        length_style="regular",
        neckline="vneck",
    )
    worst = evaluate_virtual_fitting(
        preset_id="f_straight_std",
        season="spring_warm",
        garment_category="top",
        garment_color_hex="#1A1A1A",  # Spring Warm worst black
        fit_style="oversized",
        length_style="crop",
        neckline="turtleneck",
    )
    assert best["color_score"] >= 85
    assert best["fit_score"] >= 90
    assert best["overall_score"] >= 88
    assert best["grade"] == "S"
    assert worst["color_score"] <= 55
    assert worst["fit_score"] <= 40
    assert worst["overall_score"] < best["overall_score"] - 35
    assert 2 <= len(best["best_points"]) <= 3
    assert 1 <= len(worst["watch_outs"]) <= 2


def test_evaluate_wave_prefers_slim_crop_square() -> None:
    ideal = evaluate_virtual_fitting(
        preset_id="f_wave_petite",
        season="summer_cool",
        garment_category="top",
        garment_color_hex="#C088A0",  # Summer Cool rose pink
        fit_style="slim",
        length_style="crop",
        neckline="square",
    )
    mismatch = evaluate_virtual_fitting(
        preset_id="f_wave_petite",
        season="summer_cool",
        garment_category="top",
        garment_color_hex="#C088A0",
        fit_style="oversized",
        length_style="long",
        neckline="vneck",
    )
    assert ideal["fit_score"] >= 90
    assert mismatch["fit_score"] <= 40
    assert ideal["fit_score"] > mismatch["fit_score"]


def test_evaluate_natural_prefers_oversized_long_turtleneck() -> None:
    ideal = evaluate_virtual_fitting(
        preset_id="m_natural_athletic",
        season="autumn_warm",
        garment_category="outer",
        garment_color_hex="#B2743B",  # Autumn Warm camel
        fit_style="oversized",
        length_style="long",
        neckline="turtleneck",
    )
    mismatch = evaluate_virtual_fitting(
        preset_id="m_natural_athletic",
        season="autumn_warm",
        garment_category="outer",
        garment_color_hex="#B2743B",
        fit_style="slim",
        length_style="crop",
        neckline="square",
    )
    assert ideal["fit_score"] >= 90
    assert mismatch["fit_score"] <= 40


def test_evaluate_bottom_category_ignores_neckline_penalty() -> None:
    res = evaluate_virtual_fitting(
        preset_id="f_straight_std",
        season="winter_cool",
        garment_category="bottom",
        garment_color_hex="#1A1A1A",
        fit_style="regular",
        length_style="regular",
        neckline="turtleneck",  # Would penalize top, ignored for bottom
    )
    assert res["fit_breakdown"]["neckline_delta"] == 6
    assert res["fit_score"] >= 80


def test_evaluate_size_recommendation_adapts_to_height_and_weight() -> None:
    petite = evaluate_virtual_fitting(
        preset_id="f_wave_petite",
        season="spring_warm",
        garment_color_hex="#E8836B",
        height_cm=155,
        weight_kg=44,
    )
    tall_male = evaluate_virtual_fitting(
        preset_id="m_natural_athletic",
        season="winter_cool",
        garment_color_hex="#8F243E",
        height_cm=186,
        weight_kg=90,
    )
    assert petite["recommended_size"] == "XS"
    assert tall_male["recommended_size"] == "XXL"


# ─── 4. Stage 2 Pluggable VTON Adapter & Safe Fallback ────────────────────────


@pytest.mark.anyio
async def test_vton_degrades_cleanly_to_stage1_when_env_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("VTON_PROVIDER", raising=False)
    monkeypatch.delenv("FASHN_API_KEY", raising=False)
    monkeypatch.delenv("VTON_API_KEY", raising=False)

    res = await run_virtual_tryon(
        preset_id="f_straight_std",
        season="spring_warm",
        garment_color_hex="#E8836B",
    )
    assert res["ok"] is True
    assert res["stage"] == "stage1_preview"
    assert res["vton_configured"] is False
    assert res["provider"] == "stage1_local"
    assert res["upsell"]["price_krw"] == 2900
    assert res["upsell"]["credits"] == 10
    assert res["upsell"]["pro_unlocked"] is False
    assert res["evaluation"]["overall_score"] >= 80


@pytest.mark.anyio
async def test_vton_demo_coupon_beauty2026_unlocks_pro_meta(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("VTON_PROVIDER", raising=False)
    monkeypatch.delenv("FASHN_API_KEY", raising=False)

    res = await run_virtual_tryon(
        preset_id="f_wave_curve",
        season="summer_cool",
        garment_color_hex="#9888B0",
        coupon_code="beauty2026",
    )
    assert res["ok"] is True
    assert res["stage"] == "stage1_preview"
    assert res["upsell"]["pro_unlocked"] is True
    assert res["upsell"]["unlock_method"] == "demo_coupon"
    assert res["upsell"]["remaining_credits"] == 10


@pytest.mark.anyio
async def test_vton_rejects_invalid_coupon_and_bad_url() -> None:
    with pytest.raises(ValueError, match="쿠폰"):
        await run_virtual_tryon(
            preset_id="f_straight_std",
            season="spring_warm",
            coupon_code="INVALID999",
        )
    with pytest.raises(ValueError, match="garment_image_url"):
        await run_virtual_tryon(
            preset_id="f_straight_std",
            season="spring_warm",
            garment_image_url="javascript:alert(1)",
        )


@pytest.mark.anyio
async def test_vton_calls_external_provider_when_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VTON_PROVIDER", "fashn")
    monkeypatch.setenv("FASHN_API_KEY", "test_dummy_fashn_key")

    mock_resp = MagicMock()
    mock_resp.raise_for_status.return_value = None
    mock_resp.json.return_value = {
        "id": "job_vton_123",
        "output_url": "https://cdn.example.com/tryon/job_vton_123.png",
    }

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.post = AsyncMock(return_value=mock_resp)

    with patch("utils.virtual_fitting.httpx.AsyncClient", return_value=mock_client):
        res = await run_virtual_tryon(
            preset_id="f_natural_tall",
            season="autumn_warm",
            garment_category="outer",
            garment_color_hex="#B2743B",
            garment_image_url="https://example.com/coat.jpg",
        )
    assert res["ok"] is True
    assert res["stage"] == "stage2_vton"
    assert res["vton_configured"] is True
    assert res["provider"] == "fashn"
    assert res["job_id"] == "job_vton_123"
    assert res["render_url"].startswith("https://cdn.example.com/")


@pytest.mark.anyio
async def test_vton_degrades_cleanly_when_external_api_raises(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VTON_PROVIDER", "fashn")
    monkeypatch.setenv("FASHN_API_KEY", "test_dummy_fashn_key")

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.post = AsyncMock(side_effect=RuntimeError("timeout"))

    with patch("utils.virtual_fitting.httpx.AsyncClient", return_value=mock_client):
        res = await run_virtual_tryon(
            preset_id="m_straight_std",
            season="winter_cool",
            garment_image_url="https://example.com/shirt.jpg",
        )
    assert res["ok"] is True
    assert res["stage"] == "stage1_preview"


# ─── 5. FastAPI Endpoints ─────────────────────────────────────────────────────


def test_api_fitting_presets_endpoint() -> None:
    resp = client.get("/api/fitting/presets")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["presets"]) == 7
    assert "스트레이트" in body["skeletal_guide"]
    assert body["vton"]["pro_price_krw"] == 2900


def test_api_fitting_quick_diagnose_endpoint() -> None:
    resp = client.post(
        "/api/fitting/quick-diagnose",
        json={
            "shoulder": "wide_bony",
            "waist": "straight_long",
            "bone_structure": "prominent_frame",
            "gender": "female",
            "height_cm": 172,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["skeletal_type"] == "내추럴"
    assert body["recommended_preset_id"] == "f_natural_tall"


def test_api_fitting_quick_diagnose_invalid_height_returns_400() -> None:
    resp = client.post(
        "/api/fitting/quick-diagnose",
        json={
            "shoulder": "narrow_sloped",
            "waist": "low_defined",
            "bone_structure": "delicate_small",
            "gender": "female",
            "height_cm": 500,
        },
    )
    assert resp.status_code == 400


def test_api_fitting_evaluate_endpoint() -> None:
    resp = client.post(
        "/api/fitting/evaluate",
        json={
            "preset_id": "f_straight_std",
            "season": "spring_warm",
            "garment_category": "top",
            "garment_color_hex": "#E8836B",
            "fit_style": "regular",
            "length_style": "regular",
            "neckline": "vneck",
            "height_cm": 164,
            "weight_kg": 53,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["color_score"] >= 85
    assert body["fit_score"] >= 90
    assert body["recommended_size"] in ("S", "M", "L")
    assert len(body["best_points"]) >= 2
    assert len(body["watch_outs"]) >= 1


def test_api_fitting_evaluate_invalid_preset_returns_400() -> None:
    resp = client.post(
        "/api/fitting/evaluate",
        json={
            "preset_id": "does_not_exist",
            "season": "spring_warm",
        },
    )
    assert resp.status_code == 400


def test_api_fitting_virtual_tryon_endpoint_fallback_and_coupon(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("VTON_PROVIDER", raising=False)
    monkeypatch.delenv("FASHN_API_KEY", raising=False)

    resp = client.post(
        "/api/fitting/virtual-tryon",
        json={
            "preset_id": "m_wave_slim",
            "season": "summer_cool",
            "garment_category": "top",
            "garment_color_hex": "#7898B8",
            "fit_style": "slim",
            "length_style": "crop",
            "neckline": "crew",
            "coupon_code": "BEAUTY2026",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["stage"] == "stage1_preview"
    assert body["upsell"]["pro_unlocked"] is True
    assert body["upsell"]["remaining_credits"] == 10


# ─── 6. Frontend 3D Mannequin SVG & Integration Contract ──────────────────────


def test_frontend_virtual_fitting_js_renders_3d_svg_and_section() -> None:
    script = f"""
    const fs = require('fs');
    const vm = require('vm');
    const sandbox = {{ console }};
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInNewContext(fs.readFileSync({json.dumps(str(VF_JS))}, 'utf8'), sandbox);
    const VF = sandbox.BeautyVirtualFitting;
    const html = VF.renderVirtualFittingSection(
        {{ season_type: 'spring_warm', season_detail: '봄 웜톤 라이트' }},
        {{ ko: '봄 웜톤' }},
        {{}}
    );
    const svg = VF.renderMannequinSvg(VF.DEFAULT_PRESETS[1], {{
        uid: 't1',
        showGarment: true,
        garmentCategory: 'top',
        garmentColorHex: '#E8836B',
        fitStyle: 'regular',
        lengthStyle: 'regular',
        neckline: 'vneck'
    }});
    console.log(JSON.stringify({{
        presetCount: VF.DEFAULT_PRESETS.length,
        hasRadialGrad: svg.includes('radialGradient'),
        hasLinearGrad: svg.includes('linearGradient'),
        hasGarmentLayer: svg.includes('vf-garment-layer'),
        hasQuizToggle: html.includes('10초 퀵 진단'),
        hasProButton: html.includes('실사 AI 가상 피팅 (Pro · 10회 ₩2,900)'),
        hasAll7Names: VF.DEFAULT_PRESETS.every(p => html.includes(p.name))
    }}));
    """
    out = _run_node(script)
    assert out["presetCount"] == 7
    assert out["hasRadialGrad"] is True
    assert out["hasLinearGrad"] is True
    assert out["hasGarmentLayer"] is True
    assert out["hasQuizToggle"] is True
    assert out["hasProButton"] is True
    assert out["hasAll7Names"] is True


def test_index_html_and_editorial_hero_wire_virtual_fitting() -> None:
    index_text = INDEX_HTML.read_text(encoding="utf-8")
    premium_text = PREMIUM_JS.read_text(encoding="utf-8")
    assert "/static/js/virtual_fitting.js" in index_text
    assert 'data-editorial-action="fitting"' in premium_text
