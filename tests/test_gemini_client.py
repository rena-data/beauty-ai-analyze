"""Unit tests for analyzer.gemini_client (fallback chain, key rotation, JSON recovery)."""

from __future__ import annotations

import json

import pytest
from PIL import Image
from pydantic import BaseModel, Field

from analyzer.gemini_client import (
    MODEL_CHAIN,
    DomainValidationError,
    GeminiClientError,
    KeyRotator,
    generate_json_with_fallback,
    parse_json_response,
)
from tests.conftest import FakeGeminiClientFactory


class _DummySchema(BaseModel):
    score: int = Field(ge=0, le=100)


class TestParseJsonResponse:
    def test_direct_json(self) -> None:
        assert parse_json_response('{"a": 1, "b": "ok"}') == {"a": 1, "b": "ok"}

    def test_markdown_code_fence(self) -> None:
        raw = '```json\n{"season_type": "spring_warm"}\n```'
        assert parse_json_response(raw) == {"season_type": "spring_warm"}

    def test_stage2_extracts_object_from_surrounding_text(self) -> None:
        raw = '분석 결과는 다음과 같습니다:\n{"season_type": "winter_cool", "confidence": 0.9}\n감사합니다.'
        assert parse_json_response(raw) == {"season_type": "winter_cool", "confidence": 0.9}

    def test_stage3_repairs_comments_and_trailing_commas(self) -> None:
        raw = """
        {
          // single line comment
          "url": "https://example.com/a",
          "items": [1, 2,],
        }
        """
        parsed = parse_json_response(raw)
        assert parsed == {"url": "https://example.com/a", "items": [1, 2]}

    def test_empty_or_invalid_raises_json_decode_error(self) -> None:
        with pytest.raises(json.JSONDecodeError):
            parse_json_response("")
        with pytest.raises(json.JSONDecodeError):
            parse_json_response("not json at all")


class TestKeyRotator:
    def test_rotates_between_two_keys(self) -> None:
        rotator = KeyRotator(keys=["key-primary", "key-backup"])
        assert rotator.key_count() == 2
        assert rotator.current_key() == ("key-primary", 0)
        assert rotator.switch_key() is True
        assert rotator.current_key() == ("key-backup", 1)
        assert rotator.switch_key() is True
        assert rotator.current_key() == ("key-primary", 0)

    def test_single_key_does_not_rotate(self) -> None:
        rotator = KeyRotator(keys=["only-key"])
        assert rotator.switch_key() is False
        assert rotator.current_key() == ("only-key", 0)

    def test_missing_keys_raises_value_error(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
        monkeypatch.delenv("GOOGLE_API_KEY_BACKUP", raising=False)
        rotator = KeyRotator()
        assert rotator.has_keys() is False
        assert rotator.key_count() == 0
        with pytest.raises(ValueError, match="GOOGLE_API_KEY"):
            rotator.current_key()


class TestGenerateJsonWithFallback:
    def test_success_on_primary_model(self, sample_rgb_image: Image.Image) -> None:
        factory = FakeGeminiClientFactory([{"ok": True}])
        rotator = KeyRotator(keys=["k1"])

        result, metrics = generate_json_with_fallback(
            image=sample_rgb_image,
            prompt="test",
            endpoint="analyze",
            key_rotator=rotator,
            client_factory=factory,
            sleep_fn=lambda _: None,
        )

        assert result == {"ok": True}
        assert metrics.status == "success"
        assert metrics.model_used == MODEL_CHAIN[0]
        assert metrics.model_index == 0
        assert metrics.attempts == 1
        assert metrics.key_slot == 0

    def test_quota_429_rotates_key_and_falls_back_to_second_model(
        self, sample_rgb_image: Image.Image
    ) -> None:
        factory = FakeGeminiClientFactory(
            [
                RuntimeError("429 RESOURCE_EXHAUSTED"),
                RuntimeError("429 RESOURCE_EXHAUSTED"),
                {"ok": True},
            ]
        )
        rotator = KeyRotator(keys=["k1", "k2"])

        result, metrics = generate_json_with_fallback(
            image=sample_rgb_image,
            prompt="test",
            endpoint="analyze",
            max_retries=2,
            key_rotator=rotator,
            client_factory=factory,
            sleep_fn=lambda _: None,
        )

        assert result == {"ok": True}
        assert metrics.model_used == MODEL_CHAIN[1]
        assert metrics.model_index == 1
        assert metrics.attempts == 3
        assert [c["api_key"] for c in factory.calls] == ["k1", "k2", "k1"]

    def test_pydantic_validation_error_falls_back_to_next_model(
        self, sample_rgb_image: Image.Image
    ) -> None:
        factory = FakeGeminiClientFactory(
            [
                {"score": 999},  # violates le=100
                {"score": 85},
            ]
        )
        rotator = KeyRotator(keys=["k1"])

        result, metrics = generate_json_with_fallback(
            image=sample_rgb_image,
            prompt="test",
            endpoint="analyze",
            validator=lambda d: _DummySchema.model_validate(d).model_dump(),
            max_retries=1,
            key_rotator=rotator,
            client_factory=factory,
            sleep_fn=lambda _: None,
        )

        assert result == {"score": 85}
        assert metrics.model_used == MODEL_CHAIN[1]
        assert metrics.model_index == 1
        assert metrics.attempts == 2

    def test_domain_validation_error_stops_immediately(
        self, sample_rgb_image: Image.Image
    ) -> None:
        factory = FakeGeminiClientFactory([{"no_face": True}])
        rotator = KeyRotator(keys=["k1"])

        def _validator(d: dict) -> dict:
            if d.get("no_face"):
                raise DomainValidationError("얼굴이 감지되지 않았습니다.")
            return d

        with pytest.raises(DomainValidationError, match="얼굴이 감지되지"):
            generate_json_with_fallback(
                image=sample_rgb_image,
                prompt="test",
                endpoint="analyze",
                validator=_validator,
                max_retries=2,
                key_rotator=rotator,
                client_factory=factory,
                sleep_fn=lambda _: None,
            )

        assert len(factory.calls) == 1

    def test_all_models_failed_raises_gemini_client_error_with_metrics(
        self, sample_rgb_image: Image.Image
    ) -> None:
        factory = FakeGeminiClientFactory(
            [RuntimeError("503 UNAVAILABLE"), RuntimeError("503 UNAVAILABLE")]
        )
        rotator = KeyRotator(keys=["k1"])

        with pytest.raises(GeminiClientError) as exc_info:
            generate_json_with_fallback(
                image=sample_rgb_image,
                prompt="test",
                endpoint="analyze",
                model_chain=["m1", "m2"],
                max_retries=1,
                key_rotator=rotator,
                client_factory=factory,
                sleep_fn=lambda _: None,
            )

        assert exc_info.value.metrics.status == "error"
        assert exc_info.value.metrics.attempts == 2
        assert "503" in str(exc_info.value)
