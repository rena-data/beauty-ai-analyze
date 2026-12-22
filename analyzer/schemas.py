"""Pydantic v2 validation schemas for AI analysis results and image quality reports."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

SeasonLiteral = Literal["spring_warm", "summer_cool", "autumn_warm", "winter_cool"]
MatchGradeLiteral = Literal["S", "A", "B", "C"]

VALID_SEASONS: tuple[str, ...] = (
    "spring_warm",
    "summer_cool",
    "autumn_warm",
    "winter_cool",
)

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


def _validate_hex_color(value: str) -> str:
    if not isinstance(value, str) or not HEX_COLOR_RE.match(value.strip()):
        raise ValueError(f"유효한 #RRGGBB 헥스 컬러가 아닙니다: {value!r}")
    return value.strip().upper()


class ImageQualityReport(BaseModel):
    """Non-blocking Pillow-based image quality assessment."""

    width: int = Field(ge=1)
    height: int = Field(ge=1)
    mean_brightness: float = Field(ge=0.0, le=255.0)
    color_cast_score: float = Field(ge=0.0, le=1.0)
    is_acceptable: bool
    warnings: list[str] = Field(default_factory=list)
    tips: list[str] = Field(default_factory=list)


class ColorItem(BaseModel):
    """Single color entry with validated #RRGGBB hex code."""

    model_config = ConfigDict(extra="allow")

    color: str = Field(min_length=1)
    hex: str
    reason: str | None = None
    effect: str | None = None

    @field_validator("hex")
    @classmethod
    def check_hex(cls, value: str) -> str:
        return _validate_hex_color(value)


class DominantColorItem(BaseModel):
    """Dominant garment color extracted during fashion matching."""

    model_config = ConfigDict(extra="allow")

    color: str = Field(min_length=1)
    hex: str
    percentage: float = Field(ge=0.0, le=100.0)

    @field_validator("hex")
    @classmethod
    def check_hex(cls, value: str) -> str:
        return _validate_hex_color(value)


class FaceRadar(BaseModel):
    """5-axis face impression radar scores (1..5)."""

    brightness: float = Field(ge=1.0, le=5.0)
    saturation: float = Field(ge=1.0, le=5.0)
    contrast: float = Field(ge=1.0, le=5.0)
    warmth: float = Field(ge=1.0, le=5.0)
    clarity: float = Field(ge=1.0, le=5.0)


class SeasonRates(BaseModel):
    """4-season match percentages (0..100)."""

    spring_warm: float = Field(ge=0.0, le=100.0)
    summer_cool: float = Field(ge=0.0, le=100.0)
    autumn_warm: float = Field(ge=0.0, le=100.0)
    winter_cool: float = Field(ge=0.0, le=100.0)


class DrapingSimulation(BaseModel):
    """Good/bad draping color simulation lists."""

    model_config = ConfigDict(extra="allow")

    good_colors: list[ColorItem] = Field(default_factory=list)
    bad_colors: list[ColorItem] = Field(default_factory=list)


class PersonalColorResult(BaseModel):
    """Validated personal color analysis response from Gemini Vision."""

    model_config = ConfigDict(extra="allow")

    season_type: SeasonLiteral
    confidence: float = Field(ge=0.0, le=1.0)
    undertone: str = Field(min_length=1)
    skin_description: str = Field(min_length=1)
    analysis_reasoning: str = Field(min_length=1)

    season_detail: str | None = None
    season_rates: SeasonRates | None = None
    face_radar: FaceRadar | None = None
    best_colors: list[ColorItem] | None = None
    worst_colors: list[ColorItem] | None = None
    draping_simulation: DrapingSimulation | None = None
    one_line_conclusion: str | None = None


class FashionMatchResult(BaseModel):
    """Validated fashion item matching response from Gemini Vision."""

    model_config = ConfigDict(extra="allow")

    item_type: str = Field(min_length=1)
    dominant_colors: list[DominantColorItem] = Field(default_factory=list)
    match_grade: MatchGradeLiteral
    match_score: float = Field(ge=0.0, le=100.0)
    season_match: SeasonRates | None = None
    best_season: SeasonLiteral
    effect_on_user: str = ""
    styling_tip: str = ""
    verdict: str = ""
