"""Unit tests for analyzer.color_analyzer and PersonalColorResult schema validation."""

from __future__ import annotations

import pytest
from PIL import Image

from analyzer.color_analyzer import analyze_image, analyze_image_with_metrics
from analyzer.gemini_client import DomainValidationError, KeyRotator
from tests.conftest import FakeGeminiClientFactory, make_valid_color_payload


def test_analyze_image_with_metrics_success(sample_rgb_image: Image.Image) -> None:
    payload = make_valid_color_payload()
    factory = FakeGeminiClientFactory([payload])
    rotator = KeyRotator(keys=["test-key"])

    result, metrics = analyze_image_with_metrics(
        sample_rgb_image,
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert result["season_type"] == "spring_warm"
    assert result["confidence"] == 0.84
    assert result["best_colors"][0]["hex"] == "#E8836B"
    assert metrics.endpoint == "analyze"
    assert metrics.status == "success"


def test_analyze_image_no_face_raises_immediately(sample_rgb_image: Image.Image) -> None:
    factory = FakeGeminiClientFactory(
        [{"no_face": True, "no_face_reason": "정면 얼굴 사진이 필요합니다."}]
    )
    rotator = KeyRotator(keys=["test-key"])

    with pytest.raises(DomainValidationError, match="정면 얼굴"):
        analyze_image_with_metrics(
            sample_rgb_image,
            key_rotator=rotator,
            client_factory=factory,
            sleep_fn=lambda _: None,
        )

    assert len(factory.calls) == 1


@pytest.mark.parametrize(
    "bad_override",
    [
        {"season_type": "monsoon_neutral"},
        {"confidence": 1.5},
        {"face_radar": {"brightness": 6, "saturation": 3, "contrast": 3, "warmth": 3, "clarity": 3}},
        {"best_colors": [{"color": "코랄", "hex": "not-a-hex"}]},
    ],
)
def test_invalid_schema_triggers_fallback_to_next_model(
    sample_rgb_image: Image.Image,
    bad_override: dict,
) -> None:
    bad_payload = make_valid_color_payload(**bad_override)
    good_payload = make_valid_color_payload()
    factory = FakeGeminiClientFactory([bad_payload, good_payload])
    rotator = KeyRotator(keys=["test-key"])

    result, metrics = analyze_image_with_metrics(
        sample_rgb_image,
        max_retries=1,
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert result["season_type"] == "spring_warm"
    assert metrics.model_index == 1
    assert metrics.attempts == 2


def test_backward_compatible_analyze_image_returns_dict(sample_rgb_image: Image.Image) -> None:
    factory = FakeGeminiClientFactory([make_valid_color_payload()])
    rotator = KeyRotator(keys=["test-key"])

    result = analyze_image(
        sample_rgb_image,
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert isinstance(result, dict)
    assert result["season_type"] == "spring_warm"
