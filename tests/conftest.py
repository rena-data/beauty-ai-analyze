"""Shared pytest fixtures for offline, fully mocked Beauty AI Analyze tests."""

from __future__ import annotations

import io
import json
import sys
from types import ModuleType, SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image


def _ensure_optional_sdk_stubs() -> None:
    """Allow offline unit tests to run even if google-genai or supabase wheels are absent."""
    if "google.genai" not in sys.modules:
        try:
            import google.genai  # noqa: F401
        except ImportError:
            google_mod = sys.modules.setdefault("google", ModuleType("google"))
            genai_mod = ModuleType("google.genai")
            types_mod = ModuleType("google.genai.types")

            class _Part:
                def __init__(self, data: bytes, mime_type: str) -> None:
                    self.data = data
                    self.mime_type = mime_type

                @classmethod
                def from_bytes(cls, *, data: bytes, mime_type: str) -> _Part:
                    return cls(data=data, mime_type=mime_type)

            class _GenerateContentConfig:
                def __init__(self, **kwargs: Any) -> None:
                    self.kwargs = kwargs

            types_mod.Part = _Part  # type: ignore[attr-defined]
            types_mod.GenerateContentConfig = _GenerateContentConfig  # type: ignore[attr-defined]
            genai_mod.types = types_mod  # type: ignore[attr-defined]
            genai_mod.Client = lambda api_key: SimpleNamespace(api_key=api_key)  # type: ignore[attr-defined]
            google_mod.genai = genai_mod  # type: ignore[attr-defined]
            sys.modules["google.genai"] = genai_mod
            sys.modules["google.genai.types"] = types_mod

    if "supabase" not in sys.modules:
        try:
            import supabase  # noqa: F401
        except ImportError:
            supabase_mod = ModuleType("supabase")
            supabase_mod.create_client = lambda url, key: SimpleNamespace(url=url, key=key)  # type: ignore[attr-defined]
            sys.modules["supabase"] = supabase_mod


_ensure_optional_sdk_stubs()


def make_image_bytes(
    size: tuple[int, int] = (320, 320),
    color: tuple[int, int, int] = (140, 130, 125),
    fmt: str = "PNG",
) -> bytes:
    img = Image.new("RGB", size, color=color)
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def make_valid_color_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "season_type": "spring_warm",
        "season_detail": "봄 웜 라이트",
        "confidence": 0.84,
        "season_rates": {
            "spring_warm": 86,
            "summer_cool": 34,
            "autumn_warm": 52,
            "winter_cool": 20,
        },
        "undertone": "웜톤 (노란기 감도는 밝은 피부)",
        "skin_description": "밝고 맑은 복숭아빛 웜톤 피부입니다.",
        "analysis_reasoning": "피부의 옐로우 언더톤과 맑은 눈동자 대비가 봄 웜톤과 잘 맞습니다.",
        "face_radar": {
            "brightness": 4,
            "saturation": 3,
            "contrast": 3,
            "warmth": 4,
            "clarity": 4,
        },
        "best_colors": [
            {"color": "코랄", "hex": "#E8836B", "reason": "얼굴이 화사해 보입니다."},
        ],
        "worst_colors": [
            {"color": "블랙", "hex": "#1A1A1A", "reason": "인상이 무거워 보입니다."},
        ],
        "draping_simulation": {
            "good_colors": [{"color": "피치", "hex": "#F5C396", "effect": "생기 상승"}],
            "bad_colors": [{"color": "버건디", "hex": "#6E2038", "effect": "칙칙해 보임"}],
        },
        "one_line_conclusion": "밝고 화사한 코랄·피치 계열이 가장 잘 어울립니다.",
    }
    payload.update(overrides)
    return payload


def make_valid_fashion_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "item_type": "상의",
        "dominant_colors": [
            {"color": "코랄 핑크", "hex": "#E8836B", "percentage": 78},
            {"color": "아이보리", "hex": "#F5EDDA", "percentage": 22},
        ],
        "match_grade": "S",
        "match_score": 92,
        "season_match": {
            "spring_warm": 94,
            "summer_cool": 38,
            "autumn_warm": 65,
            "winter_cool": 22,
        },
        "best_season": "spring_warm",
        "effect_on_user": "얼굴 톤이 한층 환해지고 생기가 살아납니다.",
        "styling_tip": "크림 베이지 하의와 골드 악세사리를 매치해보세요.",
        "verdict": "봄 웜톤에게 찰떡인 베스트 컬러 아이템입니다.",
    }
    payload.update(overrides)
    return payload


class FakeGeminiClientFactory:
    """Deterministic fake client factory returning scripted responses/exceptions."""

    def __init__(self, script: list[Any]) -> None:
        self._script = list(script)
        self.calls: list[dict[str, Any]] = []

    def __call__(self, api_key: str) -> Any:
        factory = self

        class _Models:
            def generate_content(self, *, model: str, contents: Any, config: Any) -> Any:
                factory.calls.append({"api_key": api_key, "model": model})
                if not factory._script:
                    raise RuntimeError("No more scripted responses")
                nxt = factory._script.pop(0)
                if isinstance(nxt, Exception):
                    raise nxt
                text = nxt if isinstance(nxt, str) else json.dumps(nxt, ensure_ascii=False)
                return SimpleNamespace(text=text)

        return SimpleNamespace(models=_Models())


@pytest.fixture
def sample_rgb_image() -> Image.Image:
    return Image.new("RGB", (320, 320), color=(140, 130, 125))


@pytest.fixture
def api_client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """FastAPI TestClient with fresh rate limiter and clean environment."""
    import backend.main as main_mod

    main_mod._limiter.reset()
    monkeypatch.setenv("TRUSTED_PROXY_COUNT", "1")
    monkeypatch.setenv("DAILY_ANALYSIS_LIMIT", "0")
    return TestClient(main_mod.app)
