"""3D Preset Body Mannequin Virtual Fitting & Korean Skeletal Body Type Engine.

Provides:
- 7 realistic preset body models (4 female, 3 male) with Korean skeletal metadata
  (스트레이트 · 웨이브 · 내추럴).
- 3-question 10-second quick skeletal quiz (`recommend_body_preset`).
- 2-axis personal color + skeletal fit scoring (`evaluate_virtual_fitting`).
- Pluggable Stage 2 external VTON adapter (`run_virtual_tryon`) reading
  `VTON_PROVIDER` / `FASHN_API_KEY` from environment variables with clean
  Stage 1 preview fallback when unset.
"""

from __future__ import annotations

import colorsys
import hmac
import json
import math
import os
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx

from analyzer.schemas import VALID_SEASONS
from utils.billing import get_demo_coupon_code

ROOT = Path(__file__).resolve().parent.parent

VALID_SKELETAL_TYPES = ("스트레이트", "웨이브", "내추럴")
VALID_FIT_STYLES = frozenset({"slim", "regular", "oversized"})
VALID_LENGTH_STYLES = frozenset({"crop", "regular", "long"})
VALID_NECKLINES = frozenset({"crew", "vneck", "square", "turtleneck"})
VALID_GARMENT_CATEGORIES = frozenset({"top", "outer", "onepiece", "bottom"})
VALID_QUIZ_SHOULDERS = frozenset({"narrow_sloped", "balanced_thick", "wide_bony"})
VALID_QUIZ_WAISTS = frozenset({"low_defined", "high_short", "straight_long"})
VALID_QUIZ_BONES = frozenset({"delicate_small", "moderate_firm", "prominent_frame"})

HEX_COLOR_RE = re.compile(r"^#?[0-9A-Fa-f]{6}$")

VTON_PRO_PRICE_KRW = 2900
VTON_PRO_CREDITS = 10

SKELETAL_TYPE_GUIDE: dict[str, dict[str, Any]] = {
    "스트레이트": {
        "type": "스트레이트",
        "english": "Straight",
        "tagline": "탄탄한 입체감과 직선적인 바디 라인",
        "summary": "상체 중심에 탄탄한 볼륨이 있고 허리 위치가 높아 깔끔한 I라인 정핏이 가장 세련돼 보이는 체형입니다.",
        "keywords": ["I라인 실루엣", "탄탄한 정핏", "목선 개방", "고급 매트 소재"],
        "best_fits": ["regular"],
        "best_lengths": ["regular", "long"],
        "best_necklines": ["vneck", "square"],
        "best_fabrics": ["탄탄한 코튼", "울 개버딘", "실크·새틴", "하이게이지 니트"],
        "avoid_silhouettes": ["과한 오버핏·드롭숄더", "목이 답답한 하이넥·터틀넥", "프릴·셔링 과다 상의"],
    },
    "웨이브": {
        "type": "웨이브",
        "english": "Wave",
        "tagline": "부드러운 곡선미와 슬림한 상체 실루엣",
        "summary": "상체가 가늘고 무게중심이 하체에 있어 하이웨이스트·크롭 기장과 부드러운 X라인이 비율을 살려주는 체형입니다.",
        "keywords": ["X라인 실루엣", "크롭·하이웨이스트", "쇄골 강조", "가벼운 드레이프 소재"],
        "best_fits": ["slim", "regular"],
        "best_lengths": ["crop", "regular"],
        "best_necklines": ["square", "crew"],
        "best_fabrics": ["시폰·오간자", "소프트 모달", "앙고라·모헤어", "트위드"],
        "avoid_silhouettes": ["무거운 맥시 오버핏", "깊게 파인 브이넥", "로우라이즈·박시한 롱 상의"],
    },
    "내추럴": {
        "type": "내추럴",
        "english": "Natural",
        "tagline": "시원한 프레임과 모델 같은 롱 실루엣",
        "summary": "어깨와 쇄골 등 골격 프레임이 또렷해 여유 있는 오버핏과 롱 기장을 멋스럽게 소화하는 체형입니다.",
        "keywords": ["루즈·오버핏", "롱·맥시 실루엣", "드롭숄더", "텍스처 있는 천연 소재"],
        "best_fits": ["oversized", "regular"],
        "best_lengths": ["long", "regular"],
        "best_necklines": ["turtleneck", "crew"],
        "best_fabrics": ["린넨·헤비 코튼", "로게이지 니트", "데님·코듀로이", "스웨이드·트위드"],
        "avoid_silhouettes": ["몸에 딱 붙는 타이트 핏", "짧은 크롭 기장 단독 착용", "지나치게 얇고 힘없는 소재"],
    },
}

PRESET_BODY_MODELS: tuple[dict[str, Any], ...] = (
    {
        "id": "f_wave_petite",
        "gender": "female",
        "name": "웨이브 쁘띠",
        "english_name": "Wave Petite",
        "skeletal_type": "웨이브",
        "height_cm": 158,
        "height_range": "154~160cm",
        "weight_range": "44~50kg",
        "summary": "아담하고 여리여리한 상체, 크롭·하이웨이스트로 다리 비율이 확 살아나는 쁘띠 웨이브 체형",
        "body_cues": {
            "shoulder_line": "좁고 부드럽게 떨어지는 직각·슬림 어깨",
            "waist_position": "허리가 가늘고 잘록하며 무게중심이 아래쪽",
            "lower_body_ratio": "골반에 은은한 곡선감, 하이웨이스트 시 비율 극대화",
        },
        "best_necklines": ["스퀘어넥", "보트넥", "라운드넥"],
        "best_fabrics": ["소프트 코튼", "시폰·레이스", "얇은 립 니트", "트위드"],
        "avoid_silhouettes": ["발목까지 덮는 헤비 오버핏", "어깨선이 많이 내려온 빅사이즈 자켓"],
        "base_size": "S",
        "proportions": {
            "height_scale": 0.91,
            "shoulder_w": 0.86,
            "bust_w": 0.88,
            "waist_w": 0.78,
            "hip_w": 0.96,
            "leg_ratio": 0.95,
        },
    },
    {
        "id": "f_straight_std",
        "gender": "female",
        "name": "스트레이트 밸런스",
        "english_name": "Straight Balance",
        "skeletal_type": "스트레이트",
        "height_cm": 164,
        "height_range": "161~167cm",
        "weight_range": "50~56kg",
        "summary": "탄탄한 바디 밸런스와 직선적 실루엣, 브이넥·테일러드 정핏이 가장 고급스러운 체형",
        "body_cues": {
            "shoulder_line": "탄탄하고 균형 잡힌 직선형 어깨 라인",
            "waist_position": "허리 위치가 높고 상체에 입체적인 볼륨감",
            "lower_body_ratio": "허벅지는 탄탄하고 무릎 아래로 곧게 뻗은 다리 라인",
        },
        "best_necklines": ["브이넥", "오픈 카라", "스퀘어넥"],
        "best_fabrics": ["탄탄한 코튼", "울 테일러드", "실크 블렌드", "하이게이지 니트"],
        "avoid_silhouettes": ["과한 퍼프 소매·프릴 상의", "목이 꽉 막히는 두꺼운 터틀넥"],
        "base_size": "M",
        "proportions": {
            "height_scale": 0.96,
            "shoulder_w": 0.96,
            "bust_w": 0.98,
            "waist_w": 0.88,
            "hip_w": 0.95,
            "leg_ratio": 1.0,
        },
    },
    {
        "id": "f_wave_curve",
        "gender": "female",
        "name": "로맨틱 커브",
        "english_name": "Romantic Curve",
        "skeletal_type": "웨이브",
        "height_cm": 162,
        "height_range": "159~165cm",
        "weight_range": "54~62kg",
        "summary": "허리-골반 곡선 대비가 매력적인 페미닌 체형, 허리선 강조 X라인이 가장 돋보임",
        "body_cues": {
            "shoulder_line": "둥글고 부드러운 쇄골·어깨 라인",
            "waist_position": "잘록한 허리 대비 골반·바스트 곡선이 또렷함",
            "lower_body_ratio": "풍성한 힙·허벅지 곡선, 플레어·A라인과 환상 궁합",
        },
        "best_necklines": ["스퀘어넥", "하트넥", "라운드넥"],
        "best_fabrics": ["드레이프 저지", "소프트 모달", "실키 블라우스", "미디엄 니트"],
        "avoid_silhouettes": ["허리선 없는 일자 박시핏", "뻣뻣하고 두꺼운 오버사이즈 아우터"],
        "base_size": "M",
        "proportions": {
            "height_scale": 0.95,
            "shoulder_w": 0.9,
            "bust_w": 1.02,
            "waist_w": 0.8,
            "hip_w": 1.08,
            "leg_ratio": 0.96,
        },
    },
    {
        "id": "f_natural_tall",
        "gender": "female",
        "name": "내추럴 롱실루엣",
        "english_name": "Natural Tall",
        "skeletal_type": "내추럴",
        "height_cm": 172,
        "height_range": "168~176cm",
        "weight_range": "54~62kg",
        "summary": "시원한 어깨 프레임과 긴 팔다리, 루즈핏·롱코트·와이드 실루엣을 런웨이처럼 소화하는 체형",
        "body_cues": {
            "shoulder_line": "넓고 쇄골·견봉이 또렷한 모델형 프레임",
            "waist_position": "허리 곡선이 과하지 않고 길고 시원한 토르소",
            "lower_body_ratio": "긴 하체 비율, 맥시·롱 기장과 와이드 팬츠 최적화",
        },
        "best_necklines": ["루즈 터틀넥", "크루넥", "보트넥"],
        "best_fabrics": ["린넨", "헤비 코튼", "로게이지 니트", "워시드 데님"],
        "avoid_silhouettes": ["몸에 딱 달라붙는 미니 타이트핏", "짧고 얇은 베이비티 단독 착용"],
        "base_size": "L",
        "proportions": {
            "height_scale": 1.04,
            "shoulder_w": 1.04,
            "bust_w": 0.94,
            "waist_w": 0.9,
            "hip_w": 0.96,
            "leg_ratio": 1.08,
        },
    },
    {
        "id": "m_wave_slim",
        "gender": "male",
        "name": "슬림 웨이브",
        "english_name": "Slim Wave",
        "skeletal_type": "웨이브",
        "height_cm": 174,
        "height_range": "170~176cm",
        "weight_range": "58~65kg",
        "summary": "가볍고 슬림한 상체 라인, 레이어드·세미크롭·소프트 니트로 감각적인 비율을 살리는 체형",
        "body_cues": {
            "shoulder_line": "좁고 슬림한 어깨, 가벼운 상체 두께",
            "waist_position": "허리가 슬림하고 상체 대비 하체 라인이 부드러움",
            "lower_body_ratio": "세미 크롭·테이퍼드 팬츠로 다리가 길어 보이는 비율",
        },
        "best_necklines": ["크루넥", "모크넥", "레이어드 셔츠"],
        "best_fabrics": ["소프트 니트", "모헤어·부클", "가벼운 코튼", "트윌"],
        "avoid_silhouettes": ["너무 크고 무거운 빅 오버핏 코트", "깊게 파인 브이넥 단독 착용"],
        "base_size": "M",
        "proportions": {
            "height_scale": 0.96,
            "shoulder_w": 0.94,
            "bust_w": 0.9,
            "waist_w": 0.84,
            "hip_w": 0.9,
            "leg_ratio": 0.98,
        },
    },
    {
        "id": "m_straight_std",
        "gender": "male",
        "name": "스트레이트 스탠다드",
        "english_name": "Straight Standard",
        "skeletal_type": "스트레이트",
        "height_cm": 178,
        "height_range": "175~181cm",
        "weight_range": "70~78kg",
        "summary": "탄탄한 가슴과 균형 잡힌 역삼각 프레임, 정핏 테일러드·오픈카라가 가장 깔끔한 스탠다드 체형",
        "body_cues": {
            "shoulder_line": "두께감 있고 탄탄한 직선형 어깨와 가슴",
            "waist_position": "허리 위치가 안정적이며 상체 입체감이 뚜렷함",
            "lower_body_ratio": "일자·세미 테이퍼드 슬랙스가 깔끔하게 떨어지는 비율",
        },
        "best_necklines": ["브이넥", "오픈 카라 셔츠", "세미 크루넥"],
        "best_fabrics": ["탄탄한 옥스포드 코튼", "울 수트지", "하이게이지 니트", "레더"],
        "avoid_silhouettes": ["부해 보이는 드롭숄더 빅오버핏", "목이 꽉 끼는 두꺼운 터틀넥"],
        "base_size": "L",
        "proportions": {
            "height_scale": 1.0,
            "shoulder_w": 1.06,
            "bust_w": 1.04,
            "waist_w": 0.94,
            "hip_w": 0.96,
            "leg_ratio": 1.0,
        },
    },
    {
        "id": "m_natural_athletic",
        "gender": "male",
        "name": "내추럴 애슬레틱",
        "english_name": "Natural Athletic",
        "skeletal_type": "내추럴",
        "height_cm": 182,
        "height_range": "180~188cm",
        "weight_range": "76~86kg",
        "summary": "넓은 어깨 프레임과 큰 골격, 여유로운 오버핏·롱 아우터·워크웨어에서 존재감이 폭발하는 체형",
        "body_cues": {
            "shoulder_line": "넓고 각진 어깨 프레임과 뚜렷한 쇄골·관절",
            "waist_position": "긴 상체와 넉넉한 프레임, 루즈 실루엣이 자연스러움",
            "lower_body_ratio": "긴 다리와 큰 키, 와이드 데님·맥시 코트 최적화",
        },
        "best_necklines": ["루즈 터틀넥", "헤비 크루넥", "헨리넥"],
        "best_fabrics": ["헤비웨이트 코튼", "생지 데님", "코듀로이", "트위드·헤링본 울"],
        "avoid_silhouettes": ["어깨·팔이 꽉 끼는 스키니 슬림핏", "기장이 짧은 크롭 상의"],
        "base_size": "XL",
        "proportions": {
            "height_scale": 1.06,
            "shoulder_w": 1.15,
            "bust_w": 1.08,
            "waist_w": 0.98,
            "hip_w": 1.0,
            "leg_ratio": 1.06,
        },
    },
)

PRESET_BY_ID: dict[str, dict[str, Any]] = {p["id"]: p for p in PRESET_BODY_MODELS}

_SIZE_ORDER = ("XS", "S", "M", "L", "XL", "XXL")

_FIT_LABELS = {
    "slim": "슬림핏",
    "regular": "레귤러 정핏",
    "oversized": "오버핏",
}
_LENGTH_LABELS = {
    "crop": "크롭 기장",
    "regular": "레귤러 기장",
    "long": "롱 기장",
}
_NECKLINE_LABELS = {
    "crew": "라운드넥",
    "vneck": "브이넥",
    "square": "스퀘어넥",
    "turtleneck": "터틀넥",
}
_CATEGORY_LABELS = {
    "top": "상의",
    "outer": "아우터",
    "onepiece": "원피스",
    "bottom": "하의",
}
_SEASON_KO = {
    "spring_warm": "봄 웜톤",
    "summer_cool": "여름 쿨톤",
    "autumn_warm": "가을 웜톤",
    "winter_cool": "겨울 쿨톤",
}


@lru_cache(maxsize=1)
def _load_color_palettes() -> dict[str, Any]:
    path = ROOT / "data" / "color_palettes.json"
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def normalize_hex_color(hex_color: str) -> str:
    """Validate and normalize a 6-digit hex color string to `#RRGGBB`."""
    cleaned = (hex_color or "").strip()
    if not HEX_COLOR_RE.match(cleaned):
        raise ValueError(f"유효한 6자리 HEX 컬러 코드가 필요합니다: {hex_color}")
    if not cleaned.startswith("#"):
        cleaned = f"#{cleaned}"
    return cleaned.upper()


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _rgb_distance(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> float:
    """Redmean-weighted perceptual RGB distance (0 ~ ~765)."""
    r_mean = (c1[0] + c2[0]) / 2.0
    dr = c1[0] - c2[0]
    dg = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return math.sqrt(
        (2.0 + r_mean / 256.0) * dr * dr
        + 4.0 * dg * dg
        + (2.0 + (255.0 - r_mean) / 256.0) * db * db
    )


def get_presets_payload() -> dict[str, Any]:
    """Return all 7 preset body models and the Korean skeletal type guide."""
    return {
        "presets": list(PRESET_BODY_MODELS),
        "skeletal_guide": SKELETAL_TYPE_GUIDE,
        "counts": {
            "total": len(PRESET_BODY_MODELS),
            "female": sum(1 for p in PRESET_BODY_MODELS if p["gender"] == "female"),
            "male": sum(1 for p in PRESET_BODY_MODELS if p["gender"] == "male"),
        },
        "vton": {
            "configured": is_vton_configured(),
            "provider": get_vton_provider_name(),
            "pro_price_krw": VTON_PRO_PRICE_KRW,
            "pro_credits": VTON_PRO_CREDITS,
            "demo_coupon_available": True,
        },
    }


def is_vton_configured() -> bool:
    """Check whether an external Stage 2 VTON provider and API key are configured."""
    provider = os.getenv("VTON_PROVIDER", "").strip().lower()
    api_key = (os.getenv("FASHN_API_KEY") or os.getenv("VTON_API_KEY") or "").strip()
    return bool(provider and api_key)


def get_vton_provider_name() -> str:
    """Return configured VTON provider identifier, or 'stage1_local' when unset."""
    if not is_vton_configured():
        return "stage1_local"
    return os.getenv("VTON_PROVIDER", "fashn").strip().lower() or "fashn"


def recommend_body_preset(
    *,
    shoulder: str,
    waist: str,
    bone_structure: str,
    gender: str = "female",
    height_cm: float | None = None,
    weight_kg: float | None = None,
) -> dict[str, Any]:
    """3-Question 10-Second Quick Skeletal Quiz → recommended 3D preset & skeletal type."""
    clean_gender = (gender or "female").strip().lower()
    if clean_gender not in ("female", "male"):
        raise ValueError(f"성별은 female 또는 male 이어야 합니다: {gender}")

    clean_shoulder = (shoulder or "").strip().lower()
    clean_waist = (waist or "").strip().lower()
    clean_bone = (bone_structure or "").strip().lower()

    if clean_shoulder not in VALID_QUIZ_SHOULDERS:
        raise ValueError(f"유효하지 않은 어깨 응답입니다: {shoulder}")
    if clean_waist not in VALID_QUIZ_WAISTS:
        raise ValueError(f"유효하지 않은 허리 응답입니다: {waist}")
    if clean_bone not in VALID_QUIZ_BONES:
        raise ValueError(f"유효하지 않은 골격 응답입니다: {bone_structure}")

    scores: dict[str, float] = {"스트레이트": 0.0, "웨이브": 0.0, "내추럴": 0.0}
    cues: list[str] = []

    shoulder_map = {
        "narrow_sloped": ("웨이브", 1.2, "좁고 부드러운 어깨 라인"),
        "balanced_thick": ("스트레이트", 1.2, "탄탄하고 균형 잡힌 직선 어깨"),
        "wide_bony": ("내추럴", 1.2, "넓고 쇄골·뼈대가 또렷한 어깨 프레임"),
    }
    waist_map = {
        "low_defined": ("웨이브", 1.15, "잘록한 허리와 하체 중심 곡선"),
        "high_short": ("스트레이트", 1.15, "높은 허리선과 탄탄한 상체 볼륨"),
        "straight_long": ("내추럴", 1.15, "길고 시원한 일자 토르소 라인"),
    }
    bone_map = {
        "delicate_small": ("웨이브", 1.0, "가늘고 여리여리한 관절·뼈대"),
        "moderate_firm": ("스트레이트", 1.0, "관절은 작고 탄력 있는 바디 실루엣"),
        "prominent_frame": ("내추럴", 1.0, "존재감 있는 관절과 모델형 프레임"),
    }

    for mapping, answer in (
        (shoulder_map, clean_shoulder),
        (waist_map, clean_waist),
        (bone_map, clean_bone),
    ):
        s_type, weight, cue_text = mapping[answer]
        scores[s_type] += weight
        cues.append(cue_text)

    # Height lightly nudges tall/petite tie-breaks without overriding clear 2+ cues
    if height_cm is not None:
        if (clean_gender == "female" and height_cm >= 169) or (
            clean_gender == "male" and height_cm >= 181
        ):
            scores["내추럴"] += 0.25
        elif (clean_gender == "female" and height_cm <= 159) or (
            clean_gender == "male" and height_cm <= 173
        ):
            scores["웨이브"] += 0.2

    ordered = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    best_type, best_score = ordered[0]
    total_score = sum(scores.values()) or 1.0
    confidence = min(98, max(62, round((best_score / total_score) * 100 + 28)))

    # Pick the best matching 3D preset among the 7 models
    if clean_gender == "female":
        if best_type == "스트레이트":
            preset_id = "f_straight_std"
        elif best_type == "내추럴":
            preset_id = "f_natural_tall"
        else:
            # Wave female: distinguish petite vs romantic curve using height/weight
            is_curve = False
            if height_cm is not None and height_cm >= 161:
                is_curve = True
            if weight_kg is not None and weight_kg >= 53:
                is_curve = True
            if height_cm is not None and height_cm <= 159 and (weight_kg is None or weight_kg < 52):
                is_curve = False
            preset_id = "f_wave_curve" if is_curve else "f_wave_petite"
    else:
        if best_type == "스트레이트":
            preset_id = "m_straight_std"
        elif best_type == "내추럴":
            preset_id = "m_natural_athletic"
        else:
            preset_id = "m_wave_slim"

    preset = PRESET_BY_ID[preset_id]
    guide = SKELETAL_TYPE_GUIDE[best_type]
    reasoning = (
        f"{', '.join(cues)} 특징이 나타나 '{best_type}' 골격으로 진단되었으며, "
        f"'{preset['name']}'({preset['height_range']}) 마네킹이 가장 유사합니다."
    )

    return {
        "recommended_preset_id": preset_id,
        "preset": preset,
        "skeletal_type": best_type,
        "skeletal_guide": guide,
        "confidence": confidence,
        "matched_cues": cues,
        "reasoning": reasoning,
    }


def _score_color_harmony(season: str, hex_color: str) -> dict[str, Any]:
    """Compute 0-100 personal color harmony score against `data/color_palettes.json`."""
    palettes = _load_color_palettes()
    season_pal = palettes.get(season, {})
    target_rgb = _hex_to_rgb(hex_color)
    r_n, g_n, b_n = target_rgb[0] / 255.0, target_rgb[1] / 255.0, target_rgb[2] / 255.0
    h, l_val, s_val = colorsys.rgb_to_hls(r_n, g_n, b_n)

    best_entries = list(season_pal.get("best", [])) + list(season_pal.get("neutral", []))
    worst_entries = list(season_pal.get("worst", []))

    nearest_best_dist = 999.0
    nearest_best_name = ""
    for item in best_entries:
        item_hex = item.get("hex", "")
        if not HEX_COLOR_RE.match(item_hex):
            continue
        dist = _rgb_distance(target_rgb, _hex_to_rgb(item_hex))
        if dist < nearest_best_dist:
            nearest_best_dist = dist
            nearest_best_name = str(item.get("name") or item_hex)

    nearest_worst_dist = 999.0
    nearest_worst_name = ""
    for item in worst_entries:
        item_hex = item.get("hex", "")
        if not HEX_COLOR_RE.match(item_hex):
            continue
        dist = _rgb_distance(target_rgb, _hex_to_rgb(item_hex))
        if dist < nearest_worst_dist:
            nearest_worst_dist = dist
            nearest_worst_name = str(item.get("name") or item_hex)

    # Convert distances into base score
    best_affinity = max(0.0, 1.0 - (nearest_best_dist / 360.0))
    worst_penalty = max(0.0, 1.0 - (nearest_worst_dist / 220.0))

    # Subtle undertone/value bonus aligned with each season
    warm_hue = (h <= 0.17) or (h >= 0.93)
    cool_hue = 0.50 <= h <= 0.88
    season_bonus = 0.0
    if season == "spring_warm":
        if warm_hue and l_val >= 0.48:
            season_bonus += 6.0
        elif l_val < 0.22:
            season_bonus -= 8.0
    elif season == "summer_cool":
        if cool_hue and l_val >= 0.45 and s_val <= 0.65:
            season_bonus += 6.0
        elif warm_hue and s_val >= 0.65:
            season_bonus -= 6.0
    elif season == "autumn_warm":
        if warm_hue and 0.20 <= l_val <= 0.62:
            season_bonus += 6.0
        elif cool_hue and s_val >= 0.65:
            season_bonus -= 6.0
    elif season == "winter_cool":
        if (cool_hue or s_val < 0.12) and (l_val <= 0.30 or l_val >= 0.85 or s_val >= 0.55):
            season_bonus += 6.0
        elif warm_hue and 0.35 <= l_val <= 0.65 and s_val < 0.55:
            season_bonus -= 6.0

    raw_score = 54.0 + (best_affinity * 44.0) - (worst_penalty * 38.0) + season_bonus
    # If color is very close to a worst swatch and noticeably closer to worst than best, cap lower
    if nearest_worst_dist < 75.0 and nearest_worst_dist < nearest_best_dist:
        raw_score = min(raw_score, 46.0)
    elif nearest_best_dist < 55.0:
        raw_score = max(raw_score, 88.0)

    score = int(round(max(20.0, min(98.0, raw_score))))
    if score >= 82:
        verdict = "베스트 컬러 매치"
    elif score >= 66:
        verdict = "무난한 데일리 매치"
    else:
        verdict = "톤 보완 추천"

    return {
        "score": score,
        "verdict": verdict,
        "nearest_best_name": nearest_best_name,
        "nearest_worst_name": nearest_worst_name,
        "hex": hex_color,
    }


def _score_skeletal_fit(
    skeletal_type: str,
    garment_category: str,
    fit_style: str,
    length_style: str,
    neckline: str,
) -> dict[str, Any]:
    """Compute 0-100 skeletal fit harmony score using Korean 골격진단 styling rules."""
    fit_matrix: dict[str, dict[str, int]] = {
        "스트레이트": {"regular": 19, "slim": 5, "oversized": -15},
        "웨이브": {"slim": 19, "regular": 8, "oversized": -15},
        "내추럴": {"oversized": 19, "regular": 8, "slim": -15},
    }
    length_matrix: dict[str, dict[str, int]] = {
        "스트레이트": {"regular": 14, "long": 6, "crop": -11},
        "웨이브": {"crop": 16, "regular": 6, "long": -11},
        "내추럴": {"long": 16, "regular": 6, "crop": -11},
    }
    neckline_matrix: dict[str, dict[str, int]] = {
        "스트레이트": {"vneck": 16, "square": 10, "crew": -2, "turtleneck": -14},
        "웨이브": {"square": 16, "crew": 11, "turtleneck": 4, "vneck": -11},
        "내추럴": {"turtleneck": 15, "crew": 12, "vneck": 5, "square": -9},
    }

    fit_delta = fit_matrix[skeletal_type][fit_style]
    length_delta = length_matrix[skeletal_type][length_style]
    # Bottoms do not depend on neckline; weight fit/length slightly more
    if garment_category == "bottom":
        neck_delta = 6
    else:
        neck_delta = neckline_matrix[skeletal_type][neckline]

    # Small synergy bonus for signature combos
    synergy = 0
    if skeletal_type == "스트레이트" and fit_style == "regular" and neckline == "vneck":
        synergy = 4
    elif skeletal_type == "웨이브" and fit_style == "slim" and length_style == "crop":
        synergy = 4
    elif skeletal_type == "내추럴" and fit_style == "oversized" and length_style == "long":
        synergy = 4

    raw = 50 + fit_delta + length_delta + neck_delta + synergy
    score = int(max(20, min(99, raw)))

    return {
        "score": score,
        "fit_delta": fit_delta,
        "length_delta": length_delta,
        "neckline_delta": neck_delta,
        "synergy": synergy,
    }


def _recommend_size(
    preset: dict[str, Any],
    *,
    fit_style: str,
    height_cm: float | None = None,
    weight_kg: float | None = None,
) -> str:
    """Compute XS~XXL size recommendation from preset baseline + optional height/weight."""
    base_idx = _SIZE_ORDER.index(preset["base_size"])
    gender = preset["gender"]

    if height_cm is not None or weight_kg is not None:
        h = float(height_cm) if height_cm is not None else float(preset["height_cm"])
        # Default mid-weight from preset range if weight omitted
        w_nums = [int(x) for x in re.findall(r"\d+", preset["weight_range"])]
        default_w = sum(w_nums) / len(w_nums) if w_nums else (54.0 if gender == "female" else 72.0)
        w = float(weight_kg) if weight_kg is not None else default_w

        if gender == "female":
            if w < 46 and h < 160:
                idx = 0  # XS
            elif w < 52:
                idx = 1  # S
            elif w < 60:
                idx = 2  # M
            elif w < 69:
                idx = 3  # L
            elif w < 78:
                idx = 4  # XL
            else:
                idx = 5  # XXL
            if h >= 170 and idx < 3:
                idx += 1
        else:
            if w < 58 and h < 170:
                idx = 1  # S
            elif w < 68:
                idx = 2  # M
            elif w < 78:
                idx = 3  # L
            elif w < 88:
                idx = 4  # XL
            else:
                idx = 5  # XXL
            if h >= 183 and idx < 4:
                idx += 1
    else:
        idx = base_idx

    # Oversized styling works best true-to-size or +1 if user has slim baseline on natural
    if fit_style == "oversized" and preset["skeletal_type"] == "내추럴" and idx < len(_SIZE_ORDER) - 1:
        idx = min(len(_SIZE_ORDER) - 1, idx)
    elif fit_style == "slim" and preset["skeletal_type"] == "스트레이트" and idx < len(_SIZE_ORDER) - 1:
        # Straight types avoid overly tight shoulders → nudge up 1 size when choosing slim fit
        idx = min(len(_SIZE_ORDER) - 1, idx + 1)

    return _SIZE_ORDER[max(0, min(len(_SIZE_ORDER) - 1, idx))]


def evaluate_virtual_fitting(
    *,
    preset_id: str,
    season: str,
    garment_category: str = "top",
    garment_color_hex: str = "#E8836B",
    fit_style: str = "regular",
    length_style: str = "regular",
    neckline: str = "vneck",
    height_cm: float | None = None,
    weight_kg: float | None = None,
) -> dict[str, Any]:
    """2-Axis Personal Color + Skeletal Fit Virtual Fitting evaluation."""
    clean_preset_id = (preset_id or "").strip()
    if clean_preset_id not in PRESET_BY_ID:
        raise ValueError(f"지원하지 않는 바디 프리셋입니다: {preset_id}")

    clean_season = (season or "").strip()
    if clean_season not in VALID_SEASONS:
        raise ValueError(f"잘못된 시즌 타입입니다: {season}")

    clean_cat = (garment_category or "top").strip().lower()
    if clean_cat not in VALID_GARMENT_CATEGORIES:
        raise ValueError(f"지원하지 않는 의류 카테고리입니다: {garment_category}")

    clean_fit = (fit_style or "regular").strip().lower()
    if clean_fit not in VALID_FIT_STYLES:
        raise ValueError(f"지원하지 않는 핏 스타일입니다: {fit_style}")

    clean_len = (length_style or "regular").strip().lower()
    if clean_len not in VALID_LENGTH_STYLES:
        raise ValueError(f"지원하지 않는 기장 옵션입니다: {length_style}")

    clean_neck = (neckline or "crew").strip().lower()
    if clean_neck not in VALID_NECKLINES:
        raise ValueError(f"지원하지 않는 넥라인 옵션입니다: {neckline}")

    norm_hex = normalize_hex_color(garment_color_hex)
    preset = PRESET_BY_ID[clean_preset_id]
    skeletal_type = preset["skeletal_type"]

    color_info = _score_color_harmony(clean_season, norm_hex)
    fit_info = _score_skeletal_fit(skeletal_type, clean_cat, clean_fit, clean_len, clean_neck)

    color_score = color_info["score"]
    fit_score = fit_info["score"]
    overall_score = int(round(color_score * 0.48 + fit_score * 0.52))
    recommended_size = _recommend_size(
        preset,
        fit_style=clean_fit,
        height_cm=height_cm,
        weight_kg=weight_kg,
    )

    if overall_score >= 86:
        grade = "S"
    elif overall_score >= 74:
        grade = "A"
    elif overall_score >= 60:
        grade = "B"
    else:
        grade = "C"

    season_ko = _SEASON_KO.get(clean_season, clean_season)
    fit_ko = _FIT_LABELS[clean_fit]
    len_ko = _LENGTH_LABELS[clean_len]
    neck_ko = _NECKLINE_LABELS[clean_neck]
    cat_ko = _CATEGORY_LABELS[clean_cat]

    # Build 2–3 concrete best_points
    best_points: list[str] = []
    if color_score >= 78:
        best_points.append(
            f"{season_ko} 베스트 팔레트({color_info['nearest_best_name']})와 조화로운 컬러로 안색이 화사해 보입니다."
        )
    elif color_score >= 62:
        best_points.append(
            f"{season_ko} 기준 데일리로 무난한 컬러이며, {color_info['nearest_best_name']} 계열 포인트 아이템과 매치하면 완성도가 올라갑니다."
        )

    if fit_info["fit_delta"] > 0:
        best_points.append(
            f"{skeletal_type} 골격에 잘 맞는 {fit_ko} 실루엣이 체형 장점을 깔끔하게 살려줍니다."
        )
    if fit_info["length_delta"] > 0:
        best_points.append(
            f"{preset['name']}({preset['height_range']}) 비율에서 {len_ko} {cat_ko}이 전체 밸런스를 안정적으로 잡아줍니다."
        )
    if clean_cat != "bottom" and fit_info["neckline_delta"] > 0:
        best_points.append(
            f"{neck_ko} 디자인이 {skeletal_type} 골격의 목선·어깨 라인을 자연스럽게 정돈해 줍니다."
        )

    if len(best_points) < 2:
        guide = SKELETAL_TYPE_GUIDE[skeletal_type]
        best_points.append(
            f"{skeletal_type} 체형은 {', '.join(guide['best_fabrics'][:2])} 소재를 선택하면 핏 완성도가 한층 높아집니다."
        )
    if len(best_points) < 2:
        best_points.append(
            f"{preset['name']} 기준 추천 사이즈 {recommended_size}를 선택하면 어깨와 기장 밸런스가 가장 자연스럽습니다."
        )
    best_points = best_points[:3]

    # Build 1–2 honest watch_outs
    watch_outs: list[str] = []
    if color_score < 65:
        watch_outs.append(
            f"{season_ko} 워스트 톤({color_info['nearest_worst_name']})에 가까워 얼굴 바로 아래보다는 하의·아우터 레이어드로 활용하는 편이 안전합니다."
        )
    if fit_info["fit_delta"] < 0:
        watch_outs.append(
            f"{skeletal_type} 골격에서 {fit_ko}은 부해 보이거나 프레임이 어색해질 수 있어 한 단계 정돈된 실루엣을 권장합니다."
        )
    if fit_info["length_delta"] < 0:
        watch_outs.append(
            f"{len_ko}은 {skeletal_type} 체형의 무게중심을 흐트러뜨릴 수 있으니 허리선 연출(턱인/벨트)로 보완해 보세요."
        )
    if clean_cat != "bottom" and fit_info["neckline_delta"] < 0:
        watch_outs.append(
            f"{neck_ko}은 목·어깨 라인이 답답하거나 빈약해 보일 수 있어 네크리스나 이너 레이어드를 추천합니다."
        )
    if not watch_outs:
        watch_outs.append(
            f"컬러와 핏 밸런스가 우수합니다. {preset['avoid_silhouettes'][0]} 스타일만 피하면 실패 없는 코디가 됩니다."
        )
    watch_outs = watch_outs[:2]

    return {
        "preset_id": clean_preset_id,
        "preset_name": preset["name"],
        "skeletal_type": skeletal_type,
        "season": clean_season,
        "garment_category": clean_cat,
        "garment_color_hex": norm_hex,
        "fit_style": clean_fit,
        "length_style": clean_len,
        "neckline": clean_neck,
        "color_score": color_score,
        "fit_score": fit_score,
        "overall_score": overall_score,
        "grade": grade,
        "recommended_size": recommended_size,
        "best_points": best_points,
        "watch_outs": watch_outs,
        "color_analysis": color_info,
        "fit_breakdown": fit_info,
        "skeletal_guide": SKELETAL_TYPE_GUIDE[skeletal_type],
    }


async def run_virtual_tryon(
    *,
    preset_id: str,
    season: str,
    garment_category: str = "top",
    garment_color_hex: str = "#E8836B",
    fit_style: str = "regular",
    length_style: str = "regular",
    neckline: str = "vneck",
    garment_image_url: str = "",
    coupon_code: str = "",
    height_cm: float | None = None,
    weight_kg: float | None = None,
) -> dict[str, Any]:
    """Stage 2 pluggable external VTON adapter with safe Stage 1 preview fallback.

    Reads `VTON_PROVIDER` and `FASHN_API_KEY` (or `VTON_API_KEY`) strictly from
    environment variables. When unset or when external API fails, degrades
    cleanly to Stage 1 structured preview + Pro upsell metadata with zero errors.
    """
    evaluation = evaluate_virtual_fitting(
        preset_id=preset_id,
        season=season,
        garment_category=garment_category,
        garment_color_hex=garment_color_hex,
        fit_style=fit_style,
        length_style=length_style,
        neckline=neckline,
        height_cm=height_cm,
        weight_kg=weight_kg,
    )

    cleaned_coupon = (coupon_code or "").strip().upper()
    expected_coupon = get_demo_coupon_code()
    pro_unlocked = False
    unlock_method = "none"
    if cleaned_coupon:
        if not hmac.compare_digest(cleaned_coupon.encode("utf-8"), expected_coupon.encode("utf-8")):
            raise ValueError("유효하지 않은 프로 쿠폰 코드입니다.")
        pro_unlocked = True
        unlock_method = "demo_coupon"

    provider = os.getenv("VTON_PROVIDER", "").strip().lower()
    api_key = (os.getenv("FASHN_API_KEY") or os.getenv("VTON_API_KEY") or "").strip()
    clean_garment_url = (garment_image_url or "").strip()
    if clean_garment_url and not clean_garment_url.startswith(("https://", "http://")):
        raise ValueError("garment_image_url은 http:// 또는 https:// URL이어야 합니다.")

    upsell_meta = {
        "plan_name": "실사 AI 가상 피팅 Pro",
        "price_krw": VTON_PRO_PRICE_KRW,
        "credits": VTON_PRO_CREDITS,
        "price_label": f"₩{VTON_PRO_PRICE_KRW:,} / {VTON_PRO_CREDITS}회",
        "pro_unlocked": pro_unlocked,
        "unlock_method": unlock_method,
        "remaining_credits": VTON_PRO_CREDITS if pro_unlocked else 0,
        "demo_coupon_available": True,
    }

    # Attempt Stage 2 external VTON call only when provider + key + garment image URL are present
    if provider and api_key and clean_garment_url:
        endpoint = os.getenv("FASHN_API_URL", "https://api.fashn.ai/v1/run").strip()
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model_name": preset_id,
                        "garment_image": clean_garment_url,
                        "category": garment_category,
                    },
                )
                resp.raise_for_status()
                body = resp.json()
            return {
                "ok": True,
                "stage": "stage2_vton",
                "vton_configured": True,
                "provider": provider,
                "render_url": str(body.get("output_url") or body.get("id") or ""),
                "job_id": str(body.get("id") or ""),
                "evaluation": evaluation,
                "upsell": upsell_meta,
                "message": "실사 AI 가상 피팅 렌더링이 요청되었습니다.",
            }
        except Exception:
            # Degrade cleanly to Stage 1 preview on external network/API failure
            pass

    if pro_unlocked:
        message = (
            f"데모 쿠폰({expected_coupon})으로 Pro 가상 피팅 10회 패스가 활성화되었습니다. "
            "현재 환경에 외부 VTON API 키가 미설정되어 Stage 1 3D 프리뷰 모드로 안전하게 제공됩니다."
        )
    else:
        message = (
            "Stage 1 실시간 3D 마네킹 프리뷰가 준비되었습니다. "
            f"실사 AI 가상 피팅 Pro(10회 ₩{VTON_PRO_PRICE_KRW:,})는 쿠폰(BEAUTY2026) 또는 결제 후 이용할 수 있습니다."
        )

    return {
        "ok": True,
        "stage": "stage1_preview",
        "vton_configured": bool(provider and api_key),
        "provider": provider if (provider and api_key) else "stage1_local",
        "render_url": "",
        "evaluation": evaluation,
        "upsell": upsell_meta,
        "message": message,
    }
