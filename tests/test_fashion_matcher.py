"""Unit tests for analyzer.fashion_matcher and FashionMatchResult schema validation."""

from __future__ import annotations

import pytest
from PIL import Image

from analyzer.fashion_matcher import match_fashion, match_fashion_with_metrics
from analyzer.gemini_client import DomainValidationError, KeyRotator
from tests.conftest import FakeGeminiClientFactory, make_valid_fashion_payload


def test_match_fashion_with_metrics_success(sample_rgb_image: Image.Image) -> None:
    factory = FakeGeminiClientFactory([make_valid_fashion_payload()])
    rotator = KeyRotator(keys=["test-key"])

    result, metrics = match_fashion_with_metrics(
        sample_rgb_image,
        "spring_warm",
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert result["match_grade"] == "S"
    assert result["match_score"] == 92
    assert result["dominant_colors"][0]["hex"] == "#E8836B"
    assert metrics.endpoint == "fashion-match"
    assert metrics.status == "success"


def test_match_fashion_no_fashion_raises_immediately(sample_rgb_image: Image.Image) -> None:
    factory = FakeGeminiClientFactory(
        [{"no_fashion": True, "reason": "옷을 인식하지 못했습니다."}]
    )
    rotator = KeyRotator(keys=["test-key"])

    with pytest.raises(DomainValidationError, match="옷을 인식"):
        match_fashion_with_metrics(
            sample_rgb_image,
            "summer_cool",
            key_rotator=rotator,
            client_factory=factory,
            sleep_fn=lambda _: None,
        )

    assert len(factory.calls) == 1


def test_match_fashion_invalid_grade_falls_back(sample_rgb_image: Image.Image) -> None:
    bad = make_valid_fashion_payload(match_grade="Z")
    good = make_valid_fashion_payload(match_grade="A")
    factory = FakeGeminiClientFactory([bad, good])
    rotator = KeyRotator(keys=["test-key"])

    result, metrics = match_fashion_with_metrics(
        sample_rgb_image,
        "autumn_warm",
        max_retries=1,
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert result["match_grade"] == "A"
    assert metrics.model_index == 1


def test_backward_compatible_match_fashion_returns_dict(sample_rgb_image: Image.Image) -> None:
    factory = FakeGeminiClientFactory([make_valid_fashion_payload()])
    rotator = KeyRotator(keys=["test-key"])

    result = match_fashion(
        sample_rgb_image,
        "spring_warm",
        key_rotator=rotator,
        client_factory=factory,
        sleep_fn=lambda _: None,
    )

    assert isinstance(result, dict)
    assert result["best_season"] == "spring_warm"
